# Documentación Técnica y Arquitectura — Epicentro Ferretero (ERP & POS PWA)

> **Propósito de este documento:** Guía maestra de referencia para comprender al 100% cómo está construida la aplicación **Epicentro Ferretero**, cómo fluyen los datos entre Vue 3, Pinia, IndexedDB y Supabase (PostgreSQL + RPC + Storage + Edge Functions), y cómo realizar cambios o agregar nuevos módulos con total seguridad.

**Stack Principal (`package.json` y `vite.config.js`):**
- **Frontend:** Vue `3.5` (Composition API `<script setup>`), Vue Router `5.6`, Pinia `4.1`, Vite `8.4`, Tailwind CSS `4.3` (`@tailwindcss/vite`), `lucide-vue-next` `1.0`.
- **PWA y Offline-First:** `vite-plugin-pwa` `2.0` (Workbox con precaché y `registerType: 'autoUpdate'`) + `dexie` `4.4` (IndexedDB).
- **Contabilidad y Analítica:** `xlsx` `0.18` (SheetJS para Siigo Web y Dataset IA).
- **Backend (BaaS):** `@supabase/supabase-js` `2.120` (PostgreSQL con RLS, Triggers y 7 RPC transaccionales, Auth, Storage y Edge Function `notify-telegram`).
- **Alias de rutas:** `@` apunta a `./src` (definido en `vite.config.js`).

---

## 1. Mapa General y Árbol de Archivos Real

```text
src/
├── main.js                                   # Punto de entrada: monta Vue 3, registra Pinia, Vue Router y carga style.css
├── App.vue                                   # Componente raíz: inicializa useTheme() y renderiza <RouterView />
├── style.css                                 # Tokens semánticos Dark/Light Mode (:root, .dark, @theme) y utilidades (.tabular-nums, .bg-gold-metallic)
│
├── assets/                                   # Recursos estáticos heredados de la plantilla inicial de Vite
│   ├── hero.png                              # Imagen de plantilla inicial (sin uso operativo en los módulos ERP)
│   ├── vite.svg                              # Logo Vite de plantilla inicial
│   └── vue.svg                               # Logo Vue de plantilla inicial
│
├── composables/
│   └── useTheme.js                           # Singleton reactivo para Dark/Light Mode (persiste en localStorage 'ferrepos-theme' y actualiza <html class="dark"> y meta theme-color)
│
├── layouts/
│   └── MainLayout.vue                        # Marco principal autenticado: Sidebar desktop, Drawer móvil, Header (Online/Offline + toggle tema), Barra inferior móvil y disparo de sync offline
│
├── router/
│   └── index.js                              # Definición de rutas y guardián global beforeEach (sesión Supabase, perfil, protección onlyAdmin y redirección por rol)
│
├── services/
│   ├── supabase.js                           # Instancia única del cliente Supabase leyendo VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY
│   ├── telegram.js                           # Wrapper que invoca la Edge Function 'notify-telegram' de Supabase
│   ├── dexie.js                              # Base IndexedDB 'FerreteriaERP_Offline' (ventas_pendientes + catalogo_cache) y motor de sincronización FIFO contra rpc_registrar_venta
│   └── siigoExport.js                        # Generador Excel Siigo Web (FV-1), calculador de rotación 30d y generador de Dataset de Auditoría IA (2 hojas .xlsx)
│
├── stores/
│   ├── authStore.js                          # Sesión Supabase Auth, perfil de perfiles_usuarios, rol (esAdmin), login y logout
│   ├── dashboardStore.js                     # Indicadores del Dashboard Gerencial: liquidez, ventas/ganancias mes actual vs anterior, serie diaria, stock bajo y privacidad de saldos
│   ├── treasuryStore.js                      # Cuentas bancarias, libro mayor (movimientos_financieros), gastos operativos (rpc_registrar_gasto) y transferencias internas (rpc_transferir)
│   ├── suppliersStore.js                     # CRUD proveedores, documentos PDF privados en Storage, registro de compras (rpc_registrar_compra + Telegram) y confirmación de pagos (rpc_pagar_compra)
│   ├── inventoryStore.js                     # Catálogo multi-unidad de productos, subida de fotos a Storage público, caché offline en Dexie y KPIs de inventario
│   └── cartStore.js                          # Carrito POS, negociación/regateo, validación de precio piso y PIN Admin, cobro online/offline, cartera de fiados, abonos y anulaciones
│
├── utils/
│   └── formatters.js                         # Funciones puras de formateo para Colombia: formatearCOP, formatearCantidad, formatearFecha y formatearPorcentaje
│
├── components/
│   ├── HelloWorld.vue                        # Componente de ejemplo de plantilla inicial Vite (no usado en rutas)
│   ├── ModulePlaceholder.vue                 # Plantilla visual reutilizada durante la construcción inicial de módulos
│   ├── layout/
│   │   └── NavLinks.vue                      # Renderiza enlaces de navegación en 3 variantes ('sidebar', 'drawer', 'bottom') con soporte de coincidencia exacta (isExactActive)
│   ├── ui/                                   # Sistema de diseño compartido (DRY)
│   │   ├── BaseButton.vue                    # Botón estándar (variantes primary/secondary/danger/ghost, tamaños sm/md/lg y spinner de carga)
│   │   ├── BaseModal.vue                     # Modal accesible con Teleport a body, bloqueo de scroll, cierre con Escape/backdrop y slots header/default/footer
│   │   ├── KpiCard.vue                       # Tarjeta numérica gerencial con .tabular-nums, icono, variantes semánticas, tendencia y slot action
│   │   └── StatusBadge.vue                   # Píldora semántica de estado (success/warning/danger/neutral/brand) con punto indicador opcional
│   ├── treasury/                             # Modales exclusivos del Módulo Tesorería
│   │   ├── AccountFormModal.vue              # Formulario para crear nuevas cuentas bancarias / billeteras / efectivo
│   │   ├── ExpenseModal.vue                  # Formulario para registrar gastos operativos (ejecuta rpc_registrar_gasto)
│   │   └── TransferModal.vue                 # Formulario para transferencias internas entre cuentas propias (ejecuta rpc_transferir)
│   ├── suppliers/                            # Modales exclusivos del Módulo Proveedores y Compras
│   │   ├── SupplierFormModal.vue             # Formulario para crear o editar datos fiscales y bancarios de un proveedor
│   │   ├── SupplierDocsModal.vue             # Gestor y visor de PDFs legales (subida, eliminación y apertura con createSignedUrl)
│   │   ├── PurchaseFormModal.vue             # Formulario multi-ítem para registrar una compra a proveedor (rpc_registrar_compra + alerta Telegram)
│   │   └── PayPurchaseModal.vue              # Modal para confirmar transferencia y descontar saldo bancario (rpc_pagar_compra)
│   ├── inventory/                            # Modales exclusivos del Módulo Inventario
│   │   └── ProductFormModal.vue              # Formulario de creación/edición de producto con foto, IVA, código Siigo y cálculo en vivo del Precio Piso
│   └── pos/                                  # Modales exclusivos del Módulo POS y Cartera
│       ├── QuickClientModal.vue              # Creación rápida de clientes desde el mostrador sin salir del POS
│       ├── PinAuthModal.vue                  # Escudo de margen: solicita y valida pin_autorizacion de un ADMIN cuando hay ítems bajo precio piso
│       ├── CheckoutModal.vue                 # Confirmación de cobro (Efectivo / Contado Banco / Crédito Fiado) con validación de cupo de crédito
│       ├── TicketReceiptModal.vue            # Comprobante/recibo visual del ticket recién emitido (online u offline) con botón de impresión
│       └── AbonoModal.vue                    # Registro de abonos parciales o totales a facturas fiadas (ejecuta rpc_registrar_abono)
│
└── views/
    ├── LoginView.vue                         # Pantalla de inicio de sesión corporativo con validación y redirección según rol
    ├── DashboardView.vue                     # Módulo 1 (/ - ADMIN): Hero de liquidez con ojo de privacidad, Bento Grid 2x2, gráfica SVG mensual y alertas de stock
    ├── TreasuryView.vue                      # Módulo 2 (/tesoreria - ADMIN): Cuentas activas, libro mayor con filtros, gastos y transferencias
    ├── SuppliersView.vue                     # Módulo 3 (/proveedores - ADMIN): Directorio de proveedores, PDFs legales y ciclo de órdenes de compra
    ├── InventoryView.vue                     # Módulo 4 (/inventario - ADMIN/VENDEDOR): Catálogo multi-unidad, filtros, stock bajo y edición restringida a ADMIN
    ├── PosView.vue                           # Módulo 5 (/pos - ADMIN/VENDEDOR): Mostrador POS con regateo en vivo + pestaña de Historial, Cartera y Anulaciones
    └── ReportsView.vue                       # Módulo 6 (/reportes - ADMIN): Exportador Excel Siigo Web, Analítica Predictiva 30d + Auditoría IA y Cola Offline IndexedDB
```

---

## 2. Cómo se Conectan las Piezas (Flujo de Datos)

### 2.1 Recorrido completo de una operación real (Ejemplo: Cobro en POS)

En Epicentro Ferretero las vistas **nunca** ejecutan mutaciones financieras directas contra tablas SQL; delegan en su Store de Pinia, y el Store invoca los `rpc_*` atómicos de PostgreSQL (o encola en Dexie si no hay red).

```mermaid
flowchart TD
    A["PosView.vue + CheckoutModal.vue<br/>(Cajero confirma venta)"] --> B["cartStore.procesarVenta()"]
    B --> C{"¿navigator.onLine?"}

    C -- "Sí (Online)" --> D["supabase.rpc('rpc_registrar_venta', payload)"]
    D --> E["PostgreSQL (Transacción Atómica)<br/>• Valida stock y cupo_credito<br/>• Inserta ventas y detalle_ventas<br/>• Triggers: descuenta stock, calcula margen/IVA,<br/>  suma saldo en cuentas_bancarias y audita en movimientos_financieros"]
    E --> F["SELECT venta completa creada"]
    F --> G["telegram.js -> Edge Function 'notify-telegram'<br/>(Envía resumen de ticket al celular del dueño)"]
    F --> H["vaciarCarrito() + inventoryStore.cargarProductos()"]
    H --> I["TicketReceiptModal.vue<br/>(Muestra comprobante #Ticket)"]

    C -- "No (Offline)" --> J["dexie.js -> encolarVentaOffline()<br/>(Guarda en IndexedDB ventas_pendientes)"]
    J --> K["descontarStockCacheLocal() + descuento en memoria"]
    K --> L["TicketReceiptModal.vue<br/>(Comprobante OFFLINE Pendiente)"]
    L -. "Al volver internet (evento 'online')" .-> M["cartStore.sincronizarColaOffline()<br/>-> sincronizarVentasPendientes() -> rpc_registrar_venta"]
```

### 2.2 Autenticación (`authStore.js`), Guardián de Rutas (`src/router/index.js`) y Roles

1. **Inicialización (`authStore.js`):**
   - `inicializarSesion()` obtiene la sesión activa con `supabase.auth.getSession()`, carga el perfil desde `perfiles_usuarios` (`id, nombre, rol`) y registra `supabase.auth.onAuthStateChange` una sola vez (`authListenerRegistered`).
   - Expone los getters `esAdmin` (`perfil.value?.rol === 'ADMIN'`) y `estaAutenticado` (`Boolean(user.value)`).

2. **Guardián de navegación (`router.beforeEach` en `src/router/index.js`):**
   ```text
   Usuario navega a ruta X
     ├── 1. Si !authStore.authReady -> await authStore.inicializarSesion()
     ├── 2. Verifica sesión real en supabase.auth.getSession() y asegura authStore.perfil
     ├── 3. Si la ruta tiene meta.requiresAuth y NO hay sesión -> redirige a /login?redirect=...
     ├── 4. Si la ruta tiene meta.guestOnly (/login) y SÍ hay sesión:
     │        ├── rol === 'ADMIN'    -> redirige a '/' (dashboard)
     │        └── rol === 'VENDEDOR' -> redirige a '/pos'
     └── 5. Si la ruta tiene meta.onlyAdmin y rol !== 'ADMIN' -> redirige a '/pos'
   ```

3. **Diferencias reales entre `ADMIN` y `VENDEDOR`:**

| Capacidad / Ruta | `ADMIN` | `VENDEDOR` |
| --- | --- | --- |
| `/` (`DashboardView.vue`) | Acceso completo (pantalla inicial) | Bloqueado (redirigido a `/pos`) |
| `/pos` (`PosView.vue`) | Acceso completo + anular ventas + ve costos/márgenes | Acceso a mostrador, clientes y abonos; requiere PIN Admin si baja del precio piso |
| `/inventario` (`InventoryView.vue`) | Ve todos (activos e inactivos), crea, edita, sube fotos y activa/desactiva | Solo consulta productos activos (`productosActivos`) |
| `/tesoreria` (`TreasuryView.vue`) | Acceso completo | Bloqueado por Router y por RLS en PostgreSQL |
| `/proveedores` (`SuppliersView.vue`) | Acceso completo | Bloqueado por Router y por RLS en PostgreSQL |
| `/reportes` (`ReportsView.vue`) | Acceso completo (Siigo, IA y Cola Offline) | Bloqueado por Router |

---

## 3. Guía Detallada de Estilos, CSS y Dark/Light Mode

Toda la identidad visual se controla de forma centralizada en **`src/style.css`** y **`src/composables/useTheme.js`**. No se usan colores hexadecimales dispersos en los componentes; en su lugar se usan **tokens semánticos de Tailwind CSS v4**.

### 3.1 Cómo funciona el sistema de temas (`src/style.css` + `useTheme.js`)
1. `@custom-variant dark (&:where(.dark, .dark *));` le indica a Tailwind v4 que la variante `dark:` se activa cuando el elemento `<html>` tiene la clase `.dark`.
2. `:root` define las variables CSS para el **Modo Claro** (mostrador con alta luz solar) y `.dark` redefine exactamente las mismas variables para el **Modo Oscuro Ejecutivo** (predeterminado).
3. `@theme { ... }` registra esas variables como utilidades nativas de Tailwind (`bg-canvas`, `bg-surface`, `text-brand`, `border-subtle`, etc.).
4. `useTheme()` (invocado al arrancar en `App.vue` y en el botón Sol/Luna de `MainLayout.vue`):
   - Lee el tema guardado en `localStorage` bajo la clave `'ferrepos-theme'` (por defecto `'dark'`).
   - Alterna `document.documentElement.classList.toggle('dark', esOscuro)`.
   - Actualiza `document.documentElement.style.colorScheme` (para scrollbars e inputs nativos) y la etiqueta `<meta name="theme-color">` (barra superior de la PWA en móviles).

### 3.2 Mapa de Tokens Semánticos y Utilidades Especiales

| Variable CSS (`style.css`) | Clase Tailwind v4 | Light Mode (`:root`) | Dark Mode (`.dark`) | Qué parte visual controla |
| --- | --- | --- | --- | --- |
| `--bg-canvas` | `bg-canvas` | `#f8fafc` | `#0b0f17` | Fondo general de la aplicación (`html`, `body`, layout) |
| `--bg-surface` | `bg-surface` | `#ffffff` | `#131a26` | Tarjetas, tablas, sidebar, header, modales |
| `--bg-elevated` | `bg-elevated` | `#f1f5f9` | `#1a2333` | Inputs, botones secundarios, encabezados de tabla, píldoras |
| `--border-subtle` | `border-subtle`, `divide-subtle` | `#e2e8f0` | `#1e293b` | Bordes estándar y separadores entre filas |
| `--border-accent` | `border-accent-border` | `rgba(217, 119, 6, 0.35)` | `rgba(245, 158, 11, 0.30)` | Bordes destacados (Hero Card, hover de botones, alertas marca) |
| `--text-main` | `text-main` | `#0f172a` | `#f8fafc` | Títulos, cifras principales, texto primario |
| `--text-muted` | `text-muted` | `#475569` | `#94a3b8` | Subtítulos, etiquetas, placeholders, metadatos |
| `--brand-primary` | `bg-brand`, `text-brand`, `border-brand` | `#d97706` | `#f59e0b` | Color de marca dorado/ámbar ferretero |
| `--brand-hover` | `hover:bg-brand-hover` | `#b45309` | `#fbbf24` | Estado hover del color de marca |
| `--brand-contrast` | `text-brand-contrast` | `#ffffff` | `#0b0f17` | Texto legible sobre fondo `bg-brand` |
| `--brand-soft` | `bg-brand-soft` | `rgba(217, 119, 6, 0.12)` | `rgba(245, 158, 11, 0.14)` | Fondos suaves de badges e iconos de marca |
| `--semantic-success` | `text-success`, `bg-success/10` | `#059669` | `#10b981` | Ganancias, liquidez positiva, estado Online, Pagado |
| `--semantic-warning` | `text-warning`, `bg-warning/10` | `#d97706` | `#f59e0b` | Regateo, modo Offline, compras/ventas pendientes |
| `--semantic-danger` | `text-danger`, `bg-danger/10` | `#dc2626` | `#ef4444` | Stock crítico, deudas vencidas, errores, anulaciones |

**Utilidades personalizadas en `src/style.css`:**
- `.tabular-nums`: aplica `font-variant-numeric: tabular-nums;` para que todos los dígitos tengan el mismo ancho y las columnas de precios (`$ 1.250.000`), cantidades y porcentajes queden perfectamente alineadas.
- `.bg-gold-metallic`: degradado metálico dorado (`linear-gradient(135deg, #fbbf24 0%, #f59e0b 50%, #d97706 100%)`) usado en `BaseButton variant="primary"`, la acción principal del Dashboard y la línea superior de tarjetas destacadas.

---

## 4. Diccionario de Componentes Compartidos y Utilidades

### 4.1 Componentes Base UI (`src/components/ui/`)

#### `BaseButton.vue`
Botón estandarizado con estado de carga integrado (`Loader2` animado).
- **Props:**
  - `variant`: `'primary' | 'secondary' | 'danger' | 'ghost'` (default `'primary'`)
  - `size`: `'sm' | 'md' | 'lg'` (default `'md'`)
  - `type`: `'button' | 'submit'` (default `'button'`)
  - `loading`: `Boolean` (default `false`)
  - `disabled`: `Boolean` (default `false`)
  - `block`: `Boolean` (default `false` — ancho completo `w-full`)
- **Slots:** `default` (icono y texto del botón).
- **Ejemplo real (`ReportsView.vue`):**
  ```html
  <BaseButton variant="primary" size="md" :loading="exportandoSiigo" @click="exportarSiigo">
    <Download class="h-4 w-4" />
    <span>Descargar Excel Siigo (.xlsx)</span>
  </BaseButton>
  ```

#### `BaseModal.vue`
Modal responsivo (tipo *bottom sheet* en móvil y centrado en escritorio) montado vía `<Teleport to="body">`, con bloqueo automático del scroll del `body` y cierre con tecla `Escape`.
- **Props:**
  - `modelValue`: `Boolean` (**requerido**, usar con `v-model`)
  - `title`: `String` (default `''`)
  - `subtitle`: `String` (default `''`)
  - `maxWidth`: `'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl'` (default `'md'`)
  - `closeOnBackdrop`: `Boolean` (default `true`)
- **Emits:** `update:modelValue`, `close`.
- **Slots:** `header` (opcional, reemplaza título/subtítulo), `default` (cuerpo con scroll interno), `footer` (pie con botones de acción).
- **Ejemplo real (`ReportsView.vue`):**
  ```html
  <BaseModal v-model="modalDetalleOffline" title="Detalle de Venta en Cola Offline" max-width="md">
    <!-- Contenido -->
    <template #footer>
      <BaseButton variant="secondary" size="sm" @click="modalDetalleOffline = false">Cerrar</BaseButton>
    </template>
  </BaseModal>
  ```

#### `KpiCard.vue`
Tarjeta de métrica ejecutiva con tipografía `.tabular-nums` integrada.
- **Props:**
  - `title`: `String` (**requerido**)
  - `value`: `String | Number` (**requerido**)
  - `subtitle`: `String` (default `''`)
  - `icon`: `Object | Function` (icono de `lucide-vue-next`, default `null`)
  - `variant`: `'default' | 'brand' | 'success' | 'warning' | 'danger'` (default `'default'`)
  - `trend`: `String` (si inicia con `+` se pinta verde; con `-` se pinta rojo)
- **Slots:** `action` (esquina superior derecha, ideal para píldoras o botones compactos).
- **Ejemplo real (`DashboardView.vue`):**
  ```html
  <KpiCard
    title="Ganancias de Hoy"
    :value="formatearCOP(dashboardStore.gananciasHoyTotal)"
    :subtitle="subtituloGananciasHoy"
    :icon="TrendingUp"
    variant="success"
  />
  ```

#### `StatusBadge.vue`
Insignia semántica para estados de negocio (`PAGADO`, `PENDIENTE_TRANSFERENCIA`, `Exportada`, `CRÍTICO`, `Online`).
- **Props:**
  - `variant`: `'success' | 'warning' | 'danger' | 'neutral' | 'brand'` (default `'neutral'`)
  - `label`: `String` (default `''`)
  - `dot`: `Boolean` (default `true` — muestra punto de color antes del texto)
- **Slots:** `default` (si se provee, reemplaza `label`).
- **Ejemplo real (`ReportsView.vue`):**
  ```html
  <StatusBadge :variant="venta.exportado_siigo ? 'success' : 'warning'" :label="venta.exportado_siigo ? 'Exportada' : 'Pendiente'" />
  ```

### 4.2 Utilidades de Formateo (`src/utils/formatters.js`)

| Función | Entrada | Salida de ejemplo | Uso recomendado |
| --- | --- | --- | --- |
| `formatearCOP(valor)` | `1250000` / `-50000` / `null` | `"$ 1.250.000"` / `"-$ 50.000"` / `"$ 0"` | Todos los valores en Pesos Colombianos (sin decimales) |
| `formatearCantidad(valor, unidad)` | `(2.500, 'KG')` / `(10.000, 'UNIDAD')` | `"2.5 KG"` / `"10 UNIDAD"` | Stock e ítems fraccionados (`NUMERIC(12,3)`) sin ceros sobrantes |
| `formatearFecha(fechaISO, incluirHora)` | `('2026-12-16T07:45:00Z', true)` | `"16 dic 2026, 02:45 a. m."` | Fechas cortas o con hora 12h en español de Colombia (`es-CO`) |
| `formatearPorcentaje(valor)` | `18.54` / `null` | `"18.5%"` / `"0.0%"` | Márgenes, IVA y variaciones mensuales con 1 decimal fijo |

### 4.3 Servicios (`src/services/`)

- **`supabase.js`:** Exporta `supabase` (instancia configurada con `persistSession: true`, `autoRefreshToken: true`, `detectSessionInUrl: true`).
- **`telegram.js`:** Exporta `enviarNotificacionTelegram(mensaje)` que llama a `supabase.functions.invoke('notify-telegram', { body: { mensaje } })`.
- **`dexie.js`:** Exporta `db` (`FerreteriaERP_Offline`), `encolarVentaOffline(payloadVenta, resumenVisual)`, `obtenerVentasPendientes()`, `sincronizarVentasPendientes()`, `actualizarCacheCatalogo(productos)`, `obtenerCacheCatalogo()` y `descontarStockCacheLocal(itemsVendidos)`.
- **`siigoExport.js`:** Exporta `formatearFechaYYYYMMDD(fechaInput)`, `calcularRotacionProductos(productos, ventas30Dias)`, `generarExcelSiigo(ventas, opciones)` y `generarDatasetAuditoriaIA(productos, ventas30Dias)`.

---

## 5. Anatomía de los 6 Módulos y sus Stores (Pinia)

Todos los stores usan el patrón **Setup Store** (`defineStore('nombre', () => { ... })`).

### Módulo 1: Dashboard Gerencial (`/` — Solo `ADMIN`)
- **Vista:** `src/views/DashboardView.vue` (sin modales externos; gráfica diaria hecha en SVG puro reactivo).
- **Store (`src/stores/dashboardStore.js`):**
  - *Estado:* `cuentasActivas`, `ventasMesActual`, `ventasMesAnterior`, `productosStockBajo`, `ocultarSaldos` (persistido en `localStorage` `'epicentro_ocultar_saldos'`), `loading`, `error`.
  - *Getters:* `liquidezTotal`, `ventasHoyTotal`, `gananciasHoyTotal`, `dineroCedidoMes`, `totalVentasMes`, `totalGananciasMes`, `variacionVentasPorcentaje`, `variacionGananciasPorcentaje`, `serieDiariaMes`, `cantidadStockBajo`.
  - *Acciones:* `cargarDashboard()` (4 consultas en `Promise.all`), `toggleOcultarSaldos()`.
- **Supabase:** Lee `cuentas_bancarias`, `ventas`, `productos`. No ejecuta mutaciones.

### Módulo 2: Tesorería y Cuentas (`/tesoreria` — Solo `ADMIN`)
- **Vista:** `src/views/TreasuryView.vue`.
- **Modales:** `AccountFormModal.vue`, `ExpenseModal.vue`, `TransferModal.vue`.
- **Store (`src/stores/treasuryStore.js`):**
  - *Estado:* `cuentas`, `movimientos`, `loading`, `error`.
  - *Getters:* `cuentasActivas`, `saldoTotalConsolidado`.
  - *Acciones:* `cargarCuentas()`, `cargarMovimientos(filtros)`, `crearCuenta(payload)`, `toggleEstadoCuenta(id, activa)`, `registrarGasto(payload)`, `transferirEntreCuentas(payload)`.
- **Supabase:** Lee/inserta/actualiza `cuentas_bancarias`; lee `movimientos_financieros` (con JOIN a `cuentas_bancarias` y `perfiles_usuarios`); ejecuta `rpc_registrar_gasto` y `rpc_transferir`.

### Módulo 3: Proveedores y Compras (`/proveedores` — Solo `ADMIN`)
- **Vista:** `src/views/SuppliersView.vue`.
- **Modales:** `SupplierFormModal.vue`, `SupplierDocsModal.vue`, `PurchaseFormModal.vue`, `PayPurchaseModal.vue`.
- **Store (`src/stores/suppliersStore.js`):**
  - *Estado:* `proveedores`, `compras`, `loading`, `error`.
  - *Getters:* `totalPorPagar`, `comprasPendientesCount`.
  - *Acciones:* `cargarProveedores()`, `cargarCompras()`, `cargarProductosActivos()`, `guardarProveedor(payload, id)`, `subirDocumentoLegal(proveedorId, file)`, `eliminarDocumentoLegal(proveedorId, docPath)`, `obtenerUrlFirmadaDoc(path)`, `registrarCompra(payload)`, `pagarCompra(payload)`.
- **Supabase:** CRUD en `proveedores`; lectura de `compras_proveedores` + `detalle_compras` + `productos`; Storage privado `proveedores-docs`; ejecuta `rpc_registrar_compra` (+ `enviarNotificacionTelegram` y marca `notificado_telegram = true`) y `rpc_pagar_compra`.

### Módulo 4: Inventario Multi-Unidad (`/inventario` — `ADMIN` edita, `VENDEDOR` consulta)
- **Vista:** `src/views/InventoryView.vue`.
- **Modales:** `ProductFormModal.vue`.
- **Store (`src/stores/inventoryStore.js`):**
  - *Estado:* `productos`, `loading`, `error` (exporta también `UNIDADES_MEDIDA`).
  - *Getters:* `productosActivos`, `productosStockBajo`, `valorTotalInventario`.
  - *Acciones:* `cargarProductos()` (con sincronización/respaldo en `dexie.js`), `subirFotoProducto(file, sku)`, `guardarProducto(payload, id)`, `toggleEstadoProducto(id, activo)`.
- **Supabase:** CRUD en `productos`; Storage público `productos-fotos`.

### Módulo 5: Punto de Venta (POS) y Cartera (`/pos` — `ADMIN` y `VENDEDOR`)
- **Vista:** `src/views/PosView.vue` (2 pestañas: Mostrador POS y Cartera/Historial).
- **Modales:** `QuickClientModal.vue`, `PinAuthModal.vue`, `CheckoutModal.vue`, `TicketReceiptModal.vue`, `AbonoModal.vue` (y `BaseModal` inline para confirmación de anulación).
- **Store (`src/stores/cartStore.js`):**
  - *Estado:* `items`, `clienteSeleccionado`, `clientes`, `ventasHistorial`, `ventasPendientesOffline`, `sincronizandoOffline`, `loading`, `error` (exporta `DOCUMENTO_CONSUMIDOR_FINAL` y `calcularPrecioPiso`).
  - *Getters:* `subtotalBruto`, `totalIvaEstimado`, `totalAPagar`, `dineroCedidoTotal`, `gananciaNetaEstimada`, `itemsBajoPrecioPiso`, `requierePinAdmin`.
  - *Acciones:* `agregarProducto`, `actualizarCantidad`, `actualizarPrecioNegociado`, `eliminarItem`, `vaciarCarrito`, `cargarClientes`, `crearClienteRapido`, `verificarPinAdmin`, `obtenerDeudaCliente`, `procesarVenta` (online/offline + Telegram), `cargarColaOffline`, `sincronizarColaOffline`, `cargarHistorialYCartera`, `registrarAbono`, `anularVenta`.
- **Supabase:** Lee/crea `clientes`; valida PIN en `perfiles_usuarios`; lee `ventas`, `detalle_ventas`, `abonos_cartera`; ejecuta `rpc_registrar_venta`, `rpc_registrar_abono` y `rpc_anular_venta`.

### Módulo 6: Contabilidad Siigo, Analítica IA y Modo Offline (`/reportes` — Solo `ADMIN`)
- **Vista:** `src/views/ReportsView.vue` (3 pestañas: Exportar a Siigo Web, Analítica Predictiva e IA, Cola Offline - IndexedDB).
- **Modales:** `BaseModal` para inspeccionar el detalle de ventas encoladas en Dexie.
- **Stores / Servicios que consume:** `useCartStore` (para la cola offline), `supabase` (consultas directas de reportes y `UPDATE ventas SET exportado_siigo = true`), `siigoExport.js` y `dexie.js`.
- **Supabase:** Lee `ventas`, `clientes`, `detalle_ventas`, `productos`; actualiza `ventas.exportado_siigo = true`.

---

## 6. Referencia de Base de Datos, RPCs y Storage (Supabase)

### 6.1 Las 11 Tablas y sus Relaciones Clave

| Módulo | Tabla | Clave Primaria / Foráneas (FK) | Propósito |
| --- | --- | --- | --- |
| Seguridad | `perfiles_usuarios` | `id` (PK -> `auth.users.id`) | Nombre, `rol` (`ADMIN`/`VENDEDOR`) y `pin_autorizacion` |
| Tesorería | `cuentas_bancarias` | `id` (PK) | Cuentas `BANCO`, `BILLETERA`, `EFECTIVO` y `saldo_actual` |
| Tesorería | `movimientos_financieros` | `cuenta_id` -> `cuentas_bancarias`, `usuario_id` -> `perfiles_usuarios` | Libro mayor auditado de todos los ingresos/egresos |
| Inventario | `productos` | `id` (PK), `sku` (UNIQUE) | Catálogo, stock `NUMERIC(12,3)`, costos, precio base, margen mínimo, IVA y `codigo_siigo` |
| Compras | `proveedores` | `id` (PK), `nit` (UNIQUE) | Datos fiscales, cuenta bancaria y `documentos_legales` (`JSONB`) |
| Compras | `compras_proveedores` | `proveedor_id`, `cuenta_origen_id`, `usuario_id` | Cabecera de orden (`PENDIENTE_TRANSFERENCIA` / `PAGADO`) |
| Compras | `detalle_compras` | `compra_id` -> `compras_proveedores`, `producto_id` -> `productos` | Líneas de compra (`cantidad`, `costo_unitario_compra`) |
| Ventas | `clientes` | `id` (PK), `numero_documento` (UNIQUE) | Terceros y `cupo_credito` (`'222222222222'` = CONSUMIDOR FINAL) |
| Ventas | `ventas` | `cliente_id`, `usuario_id`, `cuenta_destino_id` | Ticket `SERIAL`, totales, ganancia real, dinero cedido y `exportado_siigo` |
| Ventas | `detalle_ventas` | `venta_id` -> `ventas`, `producto_id` -> `productos` | Costo histórico congelado, precio negociado, margen y pérdida vs base |
| Cartera | `abonos_cartera` | `venta_id` -> `ventas`, `cuenta_destino_id`, `usuario_id` | Pagos parciales o totales a ventas `CREDITO_FIADO` |

### 6.2 Qué hacen los Triggers en PostgreSQL (NO duplicar en Vue)
PostgreSQL ejecuta triggers automáticos (`AFTER INSERT/UPDATE/DELETE`) que garantizan integridad contable:
- Descuentan o devuelven `productos.stock_actual` al vender, comprar o anular.
- Recalculan `productos.costo_compra_actual` usando **costo promedio ponderado** al registrar compras.
- Calculan `margen_obtenido_porcentaje`, `perdida_vs_precio_base`, `dinero_cedido_negociacion`, IVA y totales en `ventas`/`detalle_ventas`.
- Actualizan `cuentas_bancarias.saldo_actual` y registran el asiento en `movimientos_financieros`.
- Crean el perfil en `perfiles_usuarios` cuando nace un usuario en `auth.users` (`on_auth_user_created`).

### 6.3 Los 7 RPC Transaccionales (`supabase.rpc`)

| Función RPC | Parámetros principales | Retorno | Excepciones clave de PostgreSQL |
| --- | --- | --- | --- |
| `rpc_registrar_venta` | `p_cliente_id`, `p_cuenta_destino`, `p_metodo_pago`, `p_items`, `p_usuario_id` | `UUID` (`ventas.id`) | Carrito vacío, método inválido, falta cuenta en contado, falta cliente en fiado, stock insuficiente, cupo de crédito excedido |
| `rpc_registrar_compra` | `p_proveedor_id`, `p_cuenta_origen`, `p_numero_factura`, `p_items`, `p_usuario_id` | `UUID` (`compras_proveedores.id`) | Proveedor inválido, ítems vacíos, cantidad `<= 0` *(no descuenta banco todavía)* |
| `rpc_pagar_compra` | `p_compra_id`, `p_cuenta_origen` | `void` | Compra inexistente o ya marcada como `'PAGADO'` |
| `rpc_registrar_abono` | `p_venta_id`, `p_cuenta_destino`, `p_monto`, `p_usuario_id` | `UUID` (`abonos_cartera.id`) | Venta no existe, no es `CREDITO_FIADO`, monto `<= 0` o supera el saldo pendiente |
| `rpc_registrar_gasto` | `p_cuenta_id`, `p_monto`, `p_descripcion`, `p_usuario_id` | `UUID` (`movimientos_financieros.id`) | Cuenta inválida o monto `<= 0` |
| `rpc_transferir` | `p_cuenta_origen`, `p_cuenta_destino`, `p_monto`, `p_descripcion`, `p_usuario_id` | `UUID` (movimiento de salida) | Cuentas iguales o `saldo_actual < p_monto` en origen |
| `rpc_anular_venta` | `p_venta_id`, `p_motivo`, `p_usuario_id` | `void` | Venta inexistente o venta `CREDITO_FIADO` que ya posee abonos en `abonos_cartera` |

### 6.4 Buckets de Supabase Storage
- **`productos-fotos` (Público):** usado en `inventoryStore.subirFotoProducto()`. Se sube el archivo con nombre `${sku}_${timestamp}_${nombre}` y se guarda la URL pública obtenida con `.getPublicUrl(path)` en `productos.foto_url`.
- **`proveedores-docs` (Privado — Solo `ADMIN`):** usado en `suppliersStore.subirDocumentoLegal()`. Se sube en `${proveedorId}/${timestamp}_${nombre}` y en `proveedores.documentos_legales` (`JSONB`) se guarda `{ nombre, url: path }` (la **ruta relativa**, nunca una URL firmada expirada). Para visualizar/descargar un PDF se solicita una URL temporal válida por 1 hora con `.createSignedUrl(path, 3600)`.

---

## 7. Zonas Sensibles / Qué NO Tocar Sin Cuidado

1. **Mutaciones financieras directas (Prohibido):**
   - Nunca reemplaces una llamada `supabase.rpc('rpc_*')` por `.insert()` o `.update()` manuales en `ventas`, `compras_proveedores`, `cuentas_bancarias` o `movimientos_financieros`. Romperías la atomicidad y los triggers.
2. **Precio Piso, Regateo y Escudo PIN Admin (`cartStore.js` + `PosView.vue`):**
   - La fórmula `calcularPrecioPiso(costo, margen) = costo * (1 + margen / 100)` y el getter `requierePinAdmin` protegen la rentabilidad del negocio. Si cambias el nombre de `costo_compra`, `margen_minimo` o `precio_final` en los ítems del carrito, debes actualizar simultáneamente `cartStore.js`, `PosView.vue` y `PinAuthModal.vue`.
   - `verificarPinAdmin()` consulta `perfiles_usuarios` con `rol = 'ADMIN'` y `pin_autorizacion`. No cambies esa política RLS ni expongas `pin_autorizacion` en `authStore.cargarPerfil()`.
3. **Esquema de IndexedDB (`src/services/dexie.js`):**
   - Si agregas o renombras índices en `db.version(1).stores(...)`, **debes crear `db.version(2).stores(...)`** (nunca mutar la versión 1 en producción) para que Dexie migre la base local sin lanzar errores de esquema en navegadores ya instalados.
   - Si cambias los parámetros de `rpc_registrar_venta`, recuerda actualizar el objeto `payloadRpc` que se guarda offline en `cartStore.procesarVenta()`.
4. **Columnas exactas de Siigo Web (`src/services/siigoExport.js`):**
   - Los nombres de las 10 columnas de `generarExcelSiigo` (`Tipo de comprobante`, `Consecutivo`, `Fecha elaboración`, `Identificación tercero`, `Código producto`, `Descripción`, `Cantidad`, `Valor unitario base`, `Código impuesto`, `Forma de pago`) corresponden al importador de Siigo Web. Renombrar cualquiera o cambiar el formato `YYYY-MM-DD` hará que Siigo rechace el archivo.
   - Mantén el marcado `exportado_siigo = true` inmediatamente después de descargar para evitar facturas duplicadas.
5. **Navegación por Roles y Ruta Exacta (`router/index.js`, `MainLayout.vue`, `NavLinks.vue`):**
   - Toda ruta administrativa debe llevar `meta: { requiresAuth: true, onlyAdmin: true }` **y** `onlyAdmin: true` en `menuItems` de `MainLayout.vue`.
   - El ítem de Inicio (`to: '/'`) **debe conservar `exact: true`** en `MainLayout.vue`, porque sin eso `NavLinks.vue` lo marcaría como activo incluso cuando estés en `/pos` o `/tesoreria`.
6. **Consumidor Final (`'222222222222'`):**
   - `DOCUMENTO_CONSUMIDOR_FINAL` en `cartStore.js` y `siigoExport.js` debe coincidir con el registro único de la tabla `clientes` en Supabase y con la convención de facturación electrónica DIAN/Siigo.

---

## 8. Recetas Paso a Paso para Modificar o Añadir Cosas Nuevas

### Receta A: Cómo añadir un nuevo campo a una tabla (ej. `ubicacion_bodega` en `productos`)

1. **Base de datos (Supabase SQL Editor):**
   ```sql
   ALTER TABLE public.productos ADD COLUMN ubicacion_bodega TEXT;
   ```
2. **Store (`src/stores/inventoryStore.js`):**
   - Agrega `ubicacion_bodega` a la constante `COLUMNAS_PRODUCTOS`.
   - En `guardarProducto(payload, id)`, inclúyelo dentro del objeto `registro`:
     ```javascript
     ubicacion_bodega: payload.ubicacion_bodega ? String(payload.ubicacion_bodega).trim() : null,
     ```
3. **Caché Offline (opcional, `src/services/dexie.js`):**
   - Si necesitas mostrar ese campo también en el POS sin internet, agrégalo en el `.map()` de `actualizarCacheCatalogo()`.
4. **Formulario (`src/components/inventory/ProductFormModal.vue`):**
   - Agrega `ubicacion_bodega: ''` al estado del formulario, cárgalo cuando llega `props.producto` para edición y agrega el `<input v-model="form.ubicacion_bodega" ... />`.
5. **Tabla (`src/views/InventoryView.vue`):**
   - Añade la columna en `<thead>` y muestra `{{ producto.ubicacion_bodega || '—' }}` en `<tbody>` (y opcionalmente inclúyelo en el filtro `productosFiltrados`).

---

### Receta B: Cómo crear un nuevo módulo/vista desde cero (ej. `Garantías`)

1. **Crear el Store (`src/stores/warrantiesStore.js`):**
   - Usa el mismo patrón Setup Store de `treasuryStore.js`: `defineStore('warranties', () => { ... })`, importando `supabase` desde `@/services/supabase`.
2. **Crear la Vista (`src/views/WarrantiesView.vue`):**
   - Usa `<script setup>`, tokens semánticos (`bg-surface`, `border-subtle`, `text-main`), componentes de `src/components/ui/` (`BaseButton`, `BaseModal`, `KpiCard`, `StatusBadge`) y formateadores de `src/utils/formatters.js`.
3. **Registrar la ruta (`src/router/index.js`):**
   - Agrega un hijo dentro del arreglo `children` de la ruta padre `/`:
     ```javascript
     {
       path: 'garantias',
       name: 'garantias',
       component: () => import('@/views/WarrantiesView.vue'),
       meta: {
         requiresAuth: true,
         onlyAdmin: true, // false si el VENDEDOR también puede entrar
         title: 'Garantías',
         subtitle: 'Control de cambios y devoluciones',
       },
     },
     ```
4. **Agregar el enlace en el menú (`src/layouts/MainLayout.vue`):**
   - Importa un icono de `lucide-vue-next` (ej. `Shield`) y agrega el objeto en `menuItems`:
     ```javascript
     {
       name: 'garantias',
       to: '/garantias',
       label: 'Garantías',
       shortLabel: 'Garantías',
       icon: Shield,
       onlyAdmin: true,
     },
     ```
   - `NavLinks.vue` lo renderizará automáticamente en Sidebar Desktop, Drawer Móvil y Barra Inferior Móvil según el rol.

---

### Receta C: Cómo cambiar un color o estilo global de forma segura

1. Abre únicamente **`src/style.css`**.
2. Modifica la variable CSS correspondiente en `:root` (Modo Claro) y/o `.dark` (Modo Oscuro). Por ejemplo, para cambiar el color de marca de ámbar a azul industrial:
   ```css
   :root {
     --brand-primary: #2563eb;
     --brand-hover: #1d4ed8;
     --brand-soft: rgba(37, 99, 235, 0.12);
     --border-accent: rgba(37, 99, 235, 0.35);
   }
   .dark {
     --brand-primary: #3b82f6;
     --brand-hover: #60a5fa;
     --brand-soft: rgba(59, 130, 246, 0.14);
     --border-accent: rgba(59, 130, 246, 0.30);
   }
   ```
3. Si también deseas cambiar el degradado de los botones principales, actualiza la clase `.bg-gold-metallic` al final de `src/style.css`.
4. Si cambias el color de fondo principal (`--bg-canvas`), actualiza igualmente `THEME_COLORS` en **`src/composables/useTheme.js`** y `theme_color`/`background_color` en **`vite.config.js`** para que la barra de estado de la PWA en Android/iOS coincida exactamente.
5. Ejecuta `npm run build` para verificar que Tailwind v4 regenere las clases sin errores.
