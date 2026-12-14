-- Lista de clientes para descargar en Excel desde el Panel (14 dic 2026).
-- Solo la administradora (exigir_admin): nadie más puede llamarla.
create or replace function public.admin_exportar_clientes()
returns table (correo text, nombre text, mascotas text, registro timestamptz, llego_por text,
               estado text, plan text, acepta_novedades boolean, ultimo_ingreso timestamptz)
language plpgsql stable security definer set search_path to '' as $$
begin
  perform public.exigir_admin();
  return query
  select lower(u.email)::text, p.nombre::text,
         (select string_agg(m.nombre, ', ' order by m.creado_en) from public.perros m where m.usuario_id = u.id)::text,
         u.created_at, coalesce(nullif(p.origen, ''), 'directo')::text,
         coalesce(s.estado, 'sin plan')::text, s.plan::text,
         coalesce((select c.aceptado from public.consentimientos c
                    where c.usuario_id = u.id and c.finalidad = 'marketing' order by c.creado_en desc limit 1), false),
         u.last_sign_in_at
    from auth.users u
    left join public.perfiles p on p.id = u.id
    left join public.suscripciones s on lower(s.email) = lower(u.email)
   where u.email is not null and u.email !~* '@example\.com$'
   order by u.created_at desc;
end $$;
revoke all on function public.admin_exportar_clientes() from public, anon;
grant execute on function public.admin_exportar_clientes() to authenticated;
