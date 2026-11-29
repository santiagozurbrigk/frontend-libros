"""Genera SQL para cargar en Supabase el export de MongoDB del sistema viejo de libros.
Es idempotente: se puede volver a correr el día del cambio para traer los datos nuevos.
Uso: python3 -I migrar_desde_mongo.py <export.json.gz> <carpeta_salida>
"""
import gzip, json, sys, os, uuid, collections

NS = uuid.UUID('7d5c1f0e-3b7a-4c55-9a8e-6f1b2a9c0d11')
ESTADOS = {'pendiente': 'pendiente', 'en proceso': 'en_proceso', 'listo para retirar': 'listo', 'entregado': 'entregado'}
MAX_BYTES = 900_000

def v(x):
    if isinstance(x, dict):
        if '$oid' in x: return x['$oid']
        for k in ('$numberInt', '$numberLong', '$numberDouble', '$numberDecimal'):
            if k in x: return float(x[k])
        if '$date' in x:
            d = x['$date']; ms = int(d['$numberLong']) if isinstance(d, dict) else None
            return f"to_timestamp({ms}/1000.0)" if ms is not None else f"'{d}'::timestamptz"
    return x

def q(s):
    return 'null' if s is None else "'" + str(s).replace("'", "''") + "'"

def j(o):
    return q(json.dumps(o, ensure_ascii=False)) + '::jsonb'

def ts(x):
    return v(x) if x is not None else 'now()'

def write_chunks(out, prefix, header, rows, footer):
    n, buf, size = 0, [], 0
    def flush():
        nonlocal n, buf, size
        if not buf: return
        n += 1
        with open(os.path.join(out, f'{prefix}_{n:02d}.sql'), 'w') as f:
            f.write(header + ',\n'.join(buf) + footer + ';\n')
        buf, size = [], 0
    for r in rows:
        if size + len(r) > MAX_BYTES: flush()
        buf.append(r); size += len(r)
    flush()
    return n

def main(src, out):
    os.makedirs(out, exist_ok=True)
    data = json.load(gzip.open(src))['collections']
    users, products, orders = data['users'], data['products'], data['orders']

    # Cuentas duplicadas por mayúsculas: se conserva la más usada recientemente.
    last_order = collections.defaultdict(float)
    for o in orders:
        t = int(o['createdAt']['$date']['$numberLong'])
        last_order[v(o['user'])] = max(last_order[v(o['user'])], t)
    by_email = collections.defaultdict(list)
    for u in users: by_email[u['email'].strip().lower()].append(u)
    keeper = {}
    for email, group in by_email.items():
        group.sort(key=lambda u: (last_order[v(u['_id'])], v(u['_id'])), reverse=True)
        for u in group: keeper[v(u['_id'])] = v(group[0]['_id'])
    def uid(oid): return str(uuid.uuid5(NS, keeper[oid]))

    # ---- usuarios (auth.users + identities; el perfil lo crea el trigger) ----
    urows, irows, roles = [], [], []
    for email, group in by_email.items():
        u = group[0]; oid = v(u['_id']); id_ = uid(oid)
        created = ts(u.get('createdAt'))
        meta = {'nombre': u.get('nombre', '').strip(), 'telefono': str(u.get('telefono') or '').strip(),
                'colegio': (u.get('carrera') or '').strip()}
        app = {'provider': 'email', 'providers': ['email'], 'legacy_id': oid}
        urows.append(f"('00000000-0000-0000-0000-000000000000','{id_}','authenticated','authenticated',{q(email)},"
                     f"{q(u['password'])},{created},{j(app)},{j(meta)},{created},now(),'','','','','','','','',false,false)")
        irows.append(f"('{id_}','{id_}',{j({'sub': id_, 'email': email, 'email_verified': True})},'email',{created},now())")
        if u.get('isAdmin'):
            roles.append((id_, 'empleado' if u.get('role') == 'empleado' else 'admin'))

    nu = write_chunks(out, '10_usuarios',
        'insert into auth.users (instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,'
        'raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change_token_new,email_change,'
        'email_change_token_current,phone_change,phone_change_token,reauthentication_token,is_sso_user,is_anonymous) values\n',
        urows, '\non conflict (id) do update set encrypted_password = excluded.encrypted_password, email = excluded.email')
    write_chunks(out, '11_identidades',
        'insert into auth.identities (provider_id,user_id,identity_data,provider,created_at,updated_at) values\n',
        irows, '\non conflict (provider_id, provider) do nothing')
    with open(os.path.join(out, '12_perfiles.sql'), 'w') as f:
        # Datos del perfil (por si el trigger no corrió en una recarga) y roles del personal.
        f.write("update public.profiles p set nombre = u.raw_user_meta_data->>'nombre', telefono = u.raw_user_meta_data->>'telefono',\n"
                "  colegio = u.raw_user_meta_data->>'colegio', email = u.email, legacy_id = u.raw_app_meta_data->>'legacy_id'\n"
                "from auth.users u where u.id = p.id and u.raw_app_meta_data ? 'legacy_id';\n")
        for id_, r in roles:
            f.write(f"update public.profiles set rol = '{r}' where id = '{id_}';\n")

    # ---- libros ----
    prows = []
    for p in products:
        img = p.get('image') or ''
        path = 'productos/' + img.rsplit('/', 1)[-1] if img.startswith('http') else None
        prows.append(f"({q(v(p['_id']))},{q(p['name'].strip())},{q((p.get('description') or '').strip())},{v(p['price'])},"
                     f"{int(v(p.get('pages') or 0))},{q(p['category'])},{q(path)},{ts(p.get('createdAt'))})")
    write_chunks(out, '20_libros', 'insert into public.products (legacy_id,nombre,descripcion,precio,paginas,categoria,imagen,created_at) values\n',
                 prows, '\non conflict (legacy_id) do update set nombre = excluded.nombre, descripcion = excluded.descripcion, '
                        'precio = excluded.precio, paginas = excluded.paginas, categoria = excluded.categoria, imagen = excluded.imagen')

    # ---- pedidos e items ----
    orows, irows2 = [], []
    for o in orders:
        oid = v(o['_id']); estado = ESTADOS[o['status']]
        orows.append(f"({q(oid)},{int(v(o['orderNumber']))},'{uid(v(o['user']))}','{estado}',{v(o['total'])},{ts(o.get('createdAt'))})")
        for it in o['products']:
            irows2.append(f"({q(oid)},{q(v(it['product']))},{int(v(it['quantity']))})")
    write_chunks(out, '30_pedidos', 'insert into public.orders (legacy_id,numero,user_id,estado,total,created_at) overriding system value values\n',
                 orows, '\non conflict (legacy_id) do update set estado = excluded.estado, user_id = excluded.user_id')
    # Items: se cargan solo para pedidos que todavía no tienen items (idempotente).
    write_chunks(out, '31_items',
        'insert into public.order_items (order_id, product_id, nombre, precio_unitario, cantidad)\n'
        'select o.id, p.id, coalesce(p.nombre, \'(libro eliminado)\'), coalesce(p.precio, 0), x.cantidad\n'
        'from (values\n', irows2,
        '\n) as x(order_legacy, product_legacy, cantidad)\n'
        'join public.orders o on o.legacy_id = x.order_legacy\n'
        'left join public.products p on p.legacy_id = x.product_legacy\n'
        'where not exists (select 1 from public.order_items i where i.order_id = o.id)')
    with open(os.path.join(out, '40_final.sql'), 'w') as f:
        f.write("select setval('public.order_number_seq', (select max(numero) from public.orders));\n")
    print(f'usuarios: {len(urows)} (de {len(users)} cuentas), personal: {roles}')
    print(f'libros: {len(prows)}, pedidos: {len(orows)}, items: {len(irows2)}')

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
