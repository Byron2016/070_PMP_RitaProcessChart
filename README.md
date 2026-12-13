# 070_PMP_RitaProcessChart

<!-- OPCIÓN 1: Español - Corta (ideal al inicio del README) -->
## 🌐 Demo en vivo

La aplicación está desplegada en Netlify y puedes probarla aquí:  
👉 **[https://ritaprocesschart.netlify.app](https://ritaprocesschart.netlify.app)**

---

<!-- OPCIÓN 2: Español - Sección de despliegue -->
## 🚀 Despliegue

Este proyecto está desplegado en **Netlify** y disponible en:  
[https://ritaprocesschart.netlify.app](https://ritaprocesschart.netlify.app)

---

<!-- OPCIÓN 3: Inglés - Corta -->
## 🌐 Live Demo

This application is deployed on Netlify and available at:  
👉 **[https://ritaprocesschart.netlify.app](https://ritaprocesschart.netlify.app)**

---

<!-- OPCIÓN 4: Inglés - Con badge de estado de Netlify (reemplaza TU-SITE-ID) -->
[![Netlify Status](https://api.netlify.com/api/v1/badges/TU-SITE-ID/deploy-status)](https://ritaprocesschart.netlify.app)

## 🌐 Live Demo

Check out the live application deployed on Netlify:  
**[https://ritaprocesschart.netlify.app](https://ritaprocesschart.netlify.app)**


---

## ⚙️ Cómo funciona el programa

La aplicación carga los grupos de procesos y las tareas desde `pmp_data.json`, baraja las actividades en la columna **PENDING** y organiza la zona **COMPLETED** en cinco fases de dirección de proyectos: **Initiating**, **Planning**, **Executing**, **Monitoring & Controlling** y **Closing**.

* **Modos de movimiento:** puedes mover actividades arrastrándolas con el mouse (con guía visual tipo *placeholder* y reordenamiento dentro de cada columna) o señalando una tarjeta con el cursor y usando atajos de teclado.
* **Cálculo en tiempo real:** cada movimiento actualiza los contadores de tarjetas por columna, el porcentaje de pendientes, el porcentaje de aciertos según el grupo correcto de cada tarea y el porcentaje de orden relativo respecto a la secuencia definida en los datos.
* **Controles adicionales:** incluye filtro de búsqueda en **PENDING**, botón para barajar, botón para devolver a **PENDING** las tareas de una columna específica, botón para reiniciar todo el tablero y modal de evaluación detallada de resultados.

---

## ⌨️ Atajos de teclado (señalando una tarjeta con el mouse)

Coloca el cursor sobre una tarjeta (los atajos funcionan fuera de campos de texto como el filtro) y presiona cualquiera de las siguientes teclas:

| Tecla(s) | Acción | Columna destino |
| :--- | :--- | :--- |
| **`i`** o **`a`** | Mueve la tarjeta señalada al final de **Initiating** | `initiating` |
| **`p`** o **`s`** | Mueve la tarjeta señalada al final de **Planning** | `planning` |
| **`e`** o **`d`** | Mueve la tarjeta señalada al final de **Executing** | `executing` |
| **`m`** o **`f`** | Mueve la tarjeta señalada al final de **Monitoring & Controlling** | `monitoring` |
| **`c`** | Mueve la tarjeta señalada al final de **Closing** | `closing` |
| **`v`** | Retorna la tarjeta señalada al final de **PENDING** (cuando está ubicada en alguna de las fases) | `pending` |
| **`z`** | Deshace el último movimiento realizado y restaura la tarjeta a su columna y posición anteriores | Columna / posición previa |

---

## 📜 Configurar velocidad o desactivar el scroll automático

El desplazamiento automático al mover una tarjeta con el teclado se controla desde el objeto `AUTO_SCROLL_CONFIG` en `src/js/script.js`, sin necesidad de alterar la lógica de movimiento:

```javascript
const AUTO_SCROLL_CONFIG = Object.freeze({
  enabled: true,
  behavior: "smooth",
  block: "nearest",
  inline: "nearest",
  highlightDurationMs: 900,
});

Desactivar el scroll automático: cambia enabled: true a enabled: false.

Ajustar la velocidad / transición del scroll: cambia behavior: "smooth" a behavior: "auto" para un desplazamiento instantáneo sin animación.

Ajustar la duración del destello visual al aterrizar: modifica highlightDurationMs (en milisegundos, por ejemplo 900 o 500).