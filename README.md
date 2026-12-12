# ✦ Panel Supply BA × ArgenReps

Panel privado para cargar y ver en vivo ventas, caja, stock, clientes, redes y ArgenReps.
Corre gratis en Cloudflare Pages + Functions + D1.

## Subirlo a Cloudflare (se puede hacer desde el celular, en dash.cloudflare.com)

1. **Base de datos:** Storage & Databases → D1 → *Create* → nombre `supply-panel-db`.
2. **Proyecto:** Workers & Pages → *Create* → pestaña **Pages** → *Connect to Git* → elegí este repo.
   - Framework preset: *None*
   - Build command: *(vacío)*
   - Build output directory: `public`
   - *Save and Deploy*
3. **Conectar la base:** proyecto → Settings → **Bindings** → Add → *D1 database* → Variable name `DB` → `supply-panel-db`.
4. **Claves** (Settings → **Variables and Secrets** → Add, tipo **Secret**, en *Production*):
   - `USERS` → `ra:TU_CLAVE,socio:CLAVE_DEL_SOCIO` (claves de 12+ caracteres, distintas entre ustedes)
   - `SESSION_SECRET` → texto random de 40+ caracteres
5. Deployments → último deploy → **Retry deployment** (para que tome la base y las claves).
6. Entrá a `https://supply-panel.pages.dev` (o el nombre que te asigne) y logueate.

En el iPhone: Safari → Compartir → **Agregar a inicio** y queda como app.

Las tablas se crean solas en el primer uso. Al arrancar: Más → Caja → **+ Movimiento → Capital inicial**.

## Seguridad

- Login con cookie `__Host-` HttpOnly, Secure, SameSite=Strict, firmada con HMAC. Dura 14 días.
- Bloqueo por fuerza bruta: 5 intentos fallidos por IP cada 15 min.
- Protección CSRF: toda escritura exige mismo origen + header propio.
- CSP estricta (sin scripts externos ni inline), HSTS, anti-iframe, no indexable por Google.
- Validación de todos los datos en el servidor y SQL siempre parametrizado.
- Todo lo que se carga, edita o borra queda en **Actividad** con usuario y hora.
- Sacar a alguien: borralo de `USERS` → pierde acceso al instante.
- Cerrar todas las sesiones: cambiá `SESSION_SECRET`.
- Backups: Más → Backup (JSON/CSV). Además D1 guarda historial de 30 días (Time Travel) para restaurar.
- **Capa extra opcional:** Zero Trust → Access → Applications → poné el dominio del panel y permití solo
  los mails de ustedes dos (código por mail). Así nadie más ve ni la pantalla de login.

## Cómo calcula

- **Ganancia de una venta** = precio × cantidad − descuento − costo − comisión + envío cobrado − envío pagado.
- **Costo** = costo puesto en Argentina (producto + flete + impuestos) por unidad.
- **Ganancia neta** = ganancia de ventas − gastos operativos (ads, packaging, envíos locales, herramientas, comisiones, otros).
- Compra de mercadería, flete internacional e impuestos son **inversión**: bajan la caja pero no la ganancia
  (ya están dentro del costo de cada producto).
- **Caja** = capital + aportes − gastos − retiros + lo cobrado (sin comisiones).
- Ventas del stock descuentan unidades solas; si borrás la venta, vuelven.

## Desarrollo local

```
npx wrangler pages dev public --d1 DB=local-db
```
con un archivo `.dev.vars` (no se sube) que tenga `USERS` y `SESSION_SECRET`.
