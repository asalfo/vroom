# Publicar Vroom! en Google Play

Los textos, las capturas y las respuestas de los formularios están en [PLAY-STORE.md](PLAY-STORE.md).

## 1. Crear la cuenta de desarrollador
En <https://play.google.com/console/signup>: cuenta personal, 25 $ una sola vez. Google comprueba tu identidad y puede tardar unos días.

## 2. Crear la clave de firma y el archivo
1. Abre la carpeta `android` en Android Studio.
2. Menú **Build → Generate Signed App Bundle / APK → Android App Bundle → Next**.
3. En *Key store path*, pulsa **Create new**. Guárdala **fuera** de la carpeta del proyecto. Elige tú las contraseñas.
4. **Next → release → Create**. El archivo queda en `android/app/release/app-release.aab`.

⚠️ Guarda una copia de la clave y de las contraseñas: hacen falta para cada actualización.

## 3. Crear la app en Play Console
**Crear aplicación**: nombre «Vroom! Vehículos para niños», español (España), gratuita.
Elige **Aplicación** (categoría Educación) y rellena las tareas del panel con PLAY-STORE.md.

## 4. Prueba cerrada
A las cuentas personales nuevas, Google suele pedirles una prueba cerrada con 12 personas apuntadas durante 14 días seguidos.
En **Probar y publicar → Pruebas → Prueba cerrada**: sube el `.aab`, añade los correos de los probadores (familia, amigos) y envíales el enlace.

## 5. Publicar
Después de la prueba, pide el **acceso a producción**. Cuando Google lo apruebe, publica la versión.

## En cada actualización
Hay que subir en uno `versionCode` en `android/app/build.gradle.kts`.

## Ojo con el móvil de casa
La versión de Google Play lleva otra firma: para instalarla hay que desinstalar antes la actual, y se pierden las estrellas, los dibujos y las voces grabadas. Mejor grabar las voces después.
