# Pared

Web app para probar composiciones de fotos en la pared. Se instala en el iPad desde Safari (Compartir → Añadir a pantalla de inicio) y funciona sin conexión.

Las fotos y los proyectos se guardan solo en el dispositivo; no se envían a ningún servidor.

## Versión beta

La beta ya forma parte de la versión normal. `/beta/` solo muestra un aviso con el enlace a la app; al abrir la normal por primera vez se trae lo que se hizo en la beta.

## Espacio

`/espacio/` es la app hermana: planta de cada habitación, muebles con medidas y revisión de reglas de interiorismo (pasos, distancias, luz, calefacción, cocina, humedad). Es independiente de Pared: tiene su propio service worker y guarda sus datos con claves `esp.*` (Pared usa `wp.*`). Desde el alzado de Espacio se puede abrir una pared en Pared con su ancho, alto, color y el mueble de delante.

Espacio abre escaneos LiDAR (GLB, glTF o el .zip de Polycam) con [three.js](https://threejs.org) (licencia MIT, copiado en `espacio/vendor/`). El escaneo se guarda en el iPad (IndexedDB), se ve en 3D y se pone debajo del plano para calcar.
