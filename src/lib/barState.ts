import { useSyncExternalStore } from 'react'
import {
  saveCloudBarData,
  resolveOrEnsureCloudAccount,
  calculateBarDataRichness,
  pushCloudRelaySnapshot,
  pullCloudRelaySnapshot,
  FullBarCloudSnapshot,
  generateUuidV4,
} from '@/lib/supabaseClient'
import type { AuthUser } from '@/lib/authStore'
import recoveredYisusSnapshotRaw from './recoveredYisusBarSnapshot.json'

export interface OrderItemState {
  productId: string
  name: string
  quantity: number
  unitPrice: number
  subtotal: number
  notes?: string
}

export interface PaymentRecord {
  id: string
  method: string
  amount: number
  timestamp: string
  operator: string
}

export interface TableState {
  id: number
  name: string
  customerName?: string
  capacity: number
  status: 'available' | 'occupied' | 'reserved'
  openedAt?: string
  operator: string
  items: OrderItemState[]
  payments: PaymentRecord[]
  total: number
  paid: number
  pending: number
  notes?: string
  appliedDiscountId?: string
}

export interface CashSessionRecord {
  id: string
  openedAt: string
  closedAt?: string
  operator: string
  initialCash: number
  cashSales: number
  electronicSales: number
  expenses: number
  expectedCash: number
  actualCash?: number
  difference?: number
  notes?: string
  status: 'open' | 'closed'
}

export interface CashState {
  initialCash: number
  cashSales: number
  electronicSales: number
  expenses: number
  expectedCash: number
  status: 'open' | 'closed'
  openedAt: string
  currentSessionId?: string
}

export interface CashMovementRecord {
  id: string
  type: 'in' | 'out' | 'sale'
  category?: string
  description: string
  amount: number
  time: string
  user: string
  sessionId?: string
}

export interface SupplierState {
  id: string
  name: string
  category: string
  contactName: string
  phone: string
  email?: string
  leadTime: string
  paymentTerms: string
  address?: string
}

export interface PurchaseItem {
  productId: string
  productName: string
  quantity: number
  unitCost: number
  subtotal: number
}

export interface PurchaseRecord {
  id: string
  supplierId: string
  supplierName: string
  invoiceNumber?: string
  items: PurchaseItem[]
  totalAmount: number
  paymentMethod: 'Efectivo Caja' | 'Transferencia' | 'Crédito'
  date: string
  user: string
  notes?: string
}

export interface InventoryMovementRecord {
  id: string
  productId: string
  productName: string
  type: 'purchase' | 'sale' | 'loss' | 'adjustment' | 'transfer'
  quantity: number
  reason: string
  time: string
  user: string
  resultingStock: number
  resultingNevera?: number
  resultingBodega?: number
}

export interface SaleReceiptRecord {
  id: string
  tableId: number
  tableName: string
  customerName?: string
  closedAt: string
  operator: string
  items: OrderItemState[]
  payments: PaymentRecord[]
  subtotal: number
  discountAmount?: number
  discountName?: string
  tip: number
  total: number
}

export type ThemePreset = 'rock-red' | 'neon-purple' | 'craft-amber' | 'lounge-cyan' | 'emerald-billar'

export interface BarSettings {
  barName: string
  nit: string
  address: string
  phone: string
  footerText: string
  tipPercentage: number
  taxPercentage: number
  logoUrl?: string
  businessType?: string
  themePreset?: ThemePreset
  brandIcon?: string
  slogan?: string
}

export interface CategoryState {
  id: string
  name: string
  icon?: string
  isDefault?: boolean
}

export interface DiscountRuleState {
  id: string
  name: string
  description?: string
  type: 'percentage' | 'fixed' | 'fixed_off' | 'fixed_price'
  value: number // Porcentaje (0-100), rebaja por unidad ($ c/u), precio fijo por unidad ($ c/u) o bono fijo total ($)
  scope: 'all' | 'category' | 'product'
  categoryName?: string
  productId?: string
  productName?: string
  isHappyHour: boolean
  startTime?: string
  endTime?: string
  days?: string[]
  businessTypeTag?: string
  isPreset: boolean
  active: boolean
}

export interface ProductState {
  id: string
  name: string
  category: string
  price: number
  cost: number
  stock: number // Total global = stock_nevera + stock_bodega
  stock_nevera?: number // Unidades frías en nevera / barra listas para servir
  stock_bodega?: number // Unidades en bodega / depósito / almacén
  min_stock: number // Mínimo global para compras a proveedores
  min_stock_nevera?: number // Mínimo en nevera para alerta de reponer / enfriar
  barcode?: string
  active?: boolean
  description?: string
}

export interface PromotionRule {
  id: string
  name: string
  category: string // 'Cervezas' | 'Licores' | 'Cócteles' | 'Snacks' | 'Sin Alcohol' | 'all'
  productId?: string // Si se especifica, aplica solo a este producto; si no, a toda la categoría
  discountType: 'percentage' | 'fixed_off' | 'fixed_price'
  discountValue: number
  daysOfWeek: number[] // 0 = Dom, 1 = Lun, ..., 6 = Sáb
  startTime: string // '00:00'
  endTime: string // '22:00' (10:00 PM)
  active: boolean
  forceActiveNow?: boolean // Permite activar/forzar manualmente fuera de horario con 1 clic
}

export interface BarData {
  operatorName: string
  activeTableId?: number
  tables: TableState[]
  cash: CashState
  movements: CashMovementRecord[]
  products: ProductState[]
  categories?: CategoryState[]
  discounts?: DiscountRuleState[]
  sessions: CashSessionRecord[]
  suppliers: SupplierState[]
  purchases: PurchaseRecord[]
  inventoryMovements: InventoryMovementRecord[]
  closedSales?: SaleReceiptRecord[]
  settings?: BarSettings
  promotions?: PromotionRule[]
  updatedAt?: string
}

export const DEFAULT_CATEGORIES: CategoryState[] = [
  { id: 'Cervezas', name: 'Cervezas', icon: '🍺', isDefault: true },
  { id: 'Licores', name: 'Licores', icon: '🥃', isDefault: true },
  { id: 'Cócteles', name: 'Cócteles', icon: '🍸', isDefault: true },
  { id: 'Snacks', name: 'Snacks', icon: '🍔', isDefault: true },
  { id: 'Sin Alcohol', name: 'Sin Alcohol', icon: '🥤', isDefault: true },
]

export const PRESET_DISCOUNTS: DiscountRuleState[] = [
  {
    id: 'preset-hh-2x1',
    name: 'Happy Hour 2x1 Cócteles (50%)',
    description: '50% OFF en Cócteles durante horario de Happy Hour',
    type: 'percentage',
    value: 50,
    scope: 'category',
    categoryName: 'Cócteles',
    isHappyHour: true,
    startTime: '16:00',
    endTime: '20:00',
    days: ['Jue', 'Vie', 'Sáb'],
    businessTypeTag: 'Predeterminado • Coctelería',
    isPreset: true,
    active: true,
  },
  {
    id: 'preset-hh-cervezas',
    name: 'Happy Hour Cervezas (-20%)',
    description: '20% de descuento en toda la categoría de Cervezas',
    type: 'percentage',
    value: 20,
    scope: 'category',
    categoryName: 'Cervezas',
    isHappyHour: true,
    startTime: '17:00',
    endTime: '21:00',
    days: ['Mié', 'Jue', 'Vie'],
    businessTypeTag: 'Predeterminado • Cervecería',
    isPreset: true,
    active: true,
  },
  {
    id: 'preset-desc-10',
    name: 'Cliente Frecuente / VIP (10%)',
    description: '10% de descuento general sobre el total de la cuenta',
    type: 'percentage',
    value: 10,
    scope: 'all',
    isHappyHour: false,
    businessTypeTag: 'Predeterminado • General',
    isPreset: true,
    active: true,
  },
  {
    id: 'preset-desc-15',
    name: 'Promo Cumpleañero / Grupo (15%)',
    description: '15% de descuento especial para reservas y cumpleañeros',
    type: 'percentage',
    value: 15,
    scope: 'all',
    isHappyHour: false,
    businessTypeTag: 'Predeterminado • Eventos',
    isPreset: true,
    active: true,
  },
  {
    id: 'preset-cortesia',
    name: 'Bono Cortesía de la Casa ($10.000)',
    description: 'Descuento fijo de $10.000 COP autorizado por administración',
    type: 'fixed',
    value: 10000,
    scope: 'all',
    isHappyHour: false,
    businessTypeTag: 'Predeterminado • Cortesía',
    isPreset: true,
    active: true,
  },
]

export const DEFAULT_SETTINGS: BarSettings = {
  barName: 'ROCK BAR',
  nit: '900.123.456-7',
  address: 'Calle 10 # 40-20, Medellín',
  phone: '+57 (4) 444-1234',
  footerText: '¡Gracias por tu visita a Rock Bar! El rock nunca muere.',
  tipPercentage: 10,
  taxPercentage: 8,
  businessType: 'Rock Bar & Pub',
  themePreset: 'rock-red',
  brandIcon: '🎸',
  slogan: 'Control en tiempo real de mesas, pedidos, cobros e inventario.',
}

const STORAGE_KEY = 'ROCK_BAR_APP_STATE_V1'

export const INITIAL_PRODUCTS: ProductState[] = [
  // Cervezas (Inventario Dual Nevera + Bodega)
  { id: 'prod-1', name: 'Corona Extra 355ml', category: 'Cervezas', price: 14000, cost: 7500, stock: 36, stock_nevera: 12, stock_bodega: 24, min_stock: 12, min_stock_nevera: 6, barcode: '7701234001' },
  { id: 'prod-2', name: 'Club Colombia Dorada 330ml', category: 'Cervezas', price: 10000, cost: 5200, stock: 48, stock_nevera: 16, stock_bodega: 32, min_stock: 15, min_stock_nevera: 8, barcode: '7701234002' },
  { id: 'prod-3', name: 'Heineken Long Neck', category: 'Cervezas', price: 15000, cost: 8000, stock: 24, stock_nevera: 4, stock_bodega: 20, min_stock: 10, min_stock_nevera: 8, barcode: '7701234003' },
  { id: 'prod-4', name: 'BBC Cajicá Miel', category: 'Cervezas', price: 16000, cost: 8800, stock: 12, stock_nevera: 2, stock_bodega: 10, min_stock: 10, min_stock_nevera: 6, barcode: '7701234004' },
  { id: 'prod-5', name: 'Poker Lata 330ml', category: 'Cervezas', price: 8000, cost: 4000, stock: 50, stock_nevera: 18, stock_bodega: 32, min_stock: 15, min_stock_nevera: 10, barcode: '7701234005' },
  { id: 'prod-6', name: 'Águila Original 330ml', category: 'Cervezas', price: 8000, cost: 4100, stock: 60, stock_nevera: 24, stock_bodega: 36, min_stock: 20, min_stock_nevera: 12, barcode: '7701234006' },

  // Licores
  { id: 'prod-7', name: 'Trago Whisky Johnnie Walker Black', category: 'Licores', price: 28000, cost: 16000, stock: 25, stock_nevera: 0, stock_bodega: 25, min_stock: 5, min_stock_nevera: 0, barcode: '7701234007' },
  { id: 'prod-8', name: 'Trago Ron Medellín 8 Años', category: 'Licores', price: 18000, cost: 9500, stock: 30, stock_nevera: 0, stock_bodega: 30, min_stock: 6, min_stock_nevera: 0, barcode: '7701234008' },
  { id: 'prod-9', name: 'Trago Aguardiente Antioqueño Azul', category: 'Licores', price: 12000, cost: 6500, stock: 40, stock_nevera: 10, stock_bodega: 30, min_stock: 10, min_stock_nevera: 5, barcode: '7701234009' },
  { id: 'prod-10', name: 'Trago Tequila José Cuervo', category: 'Licores', price: 24000, cost: 13000, stock: 20, stock_nevera: 0, stock_bodega: 20, min_stock: 4, min_stock_nevera: 0, barcode: '7701234010' },

  // Cócteles
  { id: 'prod-11', name: 'Cóctel Rock Margarita', category: 'Cócteles', price: 32000, cost: 11000, stock: 50, stock_nevera: 50, stock_bodega: 0, min_stock: 10, min_stock_nevera: 0, barcode: '7701234011' },
  { id: 'prod-12', name: 'Mojito Cubano Clásico', category: 'Cócteles', price: 28000, cost: 9500, stock: 50, stock_nevera: 50, stock_bodega: 0, min_stock: 10, min_stock_nevera: 0, barcode: '7701234012' },
  { id: 'prod-13', name: 'Gin Tonic Botanicals', category: 'Cócteles', price: 35000, cost: 13000, stock: 40, stock_nevera: 40, stock_bodega: 0, min_stock: 10, min_stock_nevera: 0, barcode: '7701234013' },

  // Snacks
  { id: 'prod-14', name: 'Nachos Cheddar & Jalapeños', category: 'Snacks', price: 26000, cost: 11500, stock: 18, stock_nevera: 0, stock_bodega: 18, min_stock: 5, min_stock_nevera: 0, barcode: '7701234014' },
  { id: 'prod-15', name: 'Alitas BBQ Rocker x8', category: 'Snacks', price: 34000, cost: 16000, stock: 15, stock_nevera: 0, stock_bodega: 15, min_stock: 6, min_stock_nevera: 0, barcode: '7701234015' },
  { id: 'prod-16', name: 'Papas Rústicas con Tocineta', category: 'Snacks', price: 22000, cost: 9000, stock: 22, stock_nevera: 0, stock_bodega: 22, min_stock: 8, min_stock_nevera: 0, barcode: '7701234016' },

  // Sin Alcohol
  { id: 'prod-17', name: 'Red Bull 250ml', category: 'Sin Alcohol', price: 15000, cost: 8500, stock: 20, stock_nevera: 6, stock_bodega: 14, min_stock: 8, min_stock_nevera: 6, barcode: '7701234017' },
  { id: 'prod-18', name: 'Agua Manantial con Gas', category: 'Sin Alcohol', price: 6000, cost: 2500, stock: 30, stock_nevera: 12, stock_bodega: 18, min_stock: 10, min_stock_nevera: 6, barcode: '7701234018' },
]

export const INITIAL_SUPPLIERS: SupplierState[] = [
  {
    id: 'sup-1',
    name: 'Bavaria S.A.',
    category: 'Cervezas & Maltas',
    contactName: 'Carlos Mendoza',
    phone: '+57 310 456 7890',
    email: 'pedidos@bavaria.com.co',
    leadTime: '24 a 48 horas',
    paymentTerms: 'Contado / Crédito 15 días',
    address: 'Zona Industrial Calle 80, Medellín',
  },
  {
    id: 'sup-2',
    name: 'Fábrica de Licores de Antioquia (FLA)',
    category: 'Licores & Aguardientes',
    contactName: 'Marcela Gómez',
    phone: '+57 300 987 6543',
    email: 'ventas@fla.com.co',
    leadTime: '48 horas',
    paymentTerms: 'Contado inmediato',
    address: 'Itagüí, Antioquia',
  },
  {
    id: 'sup-3',
    name: 'Diageo Colombia Distribuidores',
    category: 'Licores Importados & Whisky',
    contactName: 'Andrés Restrepo',
    phone: '+57 315 234 5678',
    email: 'contacto@diageocolombia.com',
    leadTime: '3 días hábiles',
    paymentTerms: 'Transferencia anticipada',
    address: 'El Poblado, Medellín',
  },
  {
    id: 'sup-4',
    name: 'Postobón & Bebidas No Alcohólicas',
    category: 'Gaseosas & Energizantes',
    contactName: 'Liliana Patiño',
    phone: '+57 312 678 1234',
    email: 'pedidos.bar@postobon.com',
    leadTime: '24 horas',
    paymentTerms: 'Efectivo o Transferencia',
    address: 'Carrera 48 # 32-102',
  },
  {
    id: 'sup-5',
    name: 'Snacks & Insumos Gourmet',
    category: 'Comidas & Snacks de Bar',
    contactName: 'Santiago Vélez',
    phone: '+57 318 890 4321',
    email: 'ventas@snacksrock.com',
    leadTime: 'Mismo día (urgencias)',
    paymentTerms: 'Contra entrega',
    address: 'Envigado, Barrio Obrero',
  },
]

export const DEFAULT_PURCHASES: PurchaseRecord[] = [
  {
    id: 'OC-101',
    supplierId: 'sup-1',
    supplierName: 'Bavaria S.A.',
    invoiceNumber: 'FACT-89210',
    date: 'Ayer, 10:00 AM',
    user: 'Cajero Principal',
    paymentMethod: 'Transferencia',
    items: [
      { productId: 'prod-1', productName: 'Corona Extra 355ml', quantity: 36, unitCost: 7500, subtotal: 270000 },
      { productId: 'prod-2', productName: 'Club Colombia Dorada 330ml', quantity: 48, unitCost: 5200, subtotal: 249600 },
    ],
    totalAmount: 519600,
    notes: 'Reabastecimiento regular de cervezas para fin de semana.',
  },
]

export const DEFAULT_INVENTORY_MOVEMENTS: InventoryMovementRecord[] = [
  {
    id: 'inv-1',
    productId: 'prod-1',
    productName: 'Corona Extra 355ml',
    type: 'purchase',
    quantity: 36,
    reason: 'Compra de inventario a Bavaria S.A. (FACT-89210)',
    time: 'Ayer, 10:00 AM',
    user: 'Cajero Principal',
    resultingStock: 36,
  },
  {
    id: 'inv-2',
    productId: 'prod-2',
    productName: 'Club Colombia Dorada 330ml',
    type: 'purchase',
    quantity: 48,
    reason: 'Compra de inventario a Bavaria S.A. (FACT-89210)',
    time: 'Ayer, 10:00 AM',
    user: 'Cajero Principal',
    resultingStock: 48,
  },
  {
    id: 'inv-3',
    productId: 'prod-5',
    productName: 'Poker Lata 330ml',
    type: 'loss',
    quantity: -2,
    reason: 'Merma por latas abolladas en bodega',
    time: 'Ayer, 04:30 PM',
    user: 'Cajero Principal',
    resultingStock: 50,
  },
  {
    id: 'inv-4',
    productId: 'prod-8',
    productName: 'Trago Ron Medellín 8 Años',
    type: 'sale',
    quantity: -4,
    reason: 'Consumo registrado Mesa 1',
    time: 'Hoy, 05:00 PM',
    user: 'Cajero Principal',
    resultingStock: 30,
  },
]

export const DEFAULT_BAR_DATA: BarData = {
  operatorName: 'Administrador',
  activeTableId: 1,
  tables: Array.from({ length: 8 }, (_, idx) => ({
    id: idx + 1,
    name: `Mesa ${idx + 1}`,
    capacity: 4,
    status: 'available',
    operator: 'Administrador',
    items: [],
    payments: [],
    total: 0,
    paid: 0,
    pending: 0,
  })),
  cash: {
    initialCash: 0,
    cashSales: 0,
    electronicSales: 0,
    expenses: 0,
    expectedCash: 0,
    status: 'closed',
    openedAt: '',
  },
  movements: [],
  products: [],
  categories: DEFAULT_CATEGORIES,
  discounts: PRESET_DISCOUNTS,
  sessions: [],
  suppliers: [],
  purchases: [],
  inventoryMovements: [],
  closedSales: [],
  settings: DEFAULT_SETTINGS,
}

let cachedData: BarData = DEFAULT_BAR_DATA
let cachedRaw: string | null = null
const listeners = new Set<() => void>()

// Extraer timestamp en milisegundos embebido en IDs tipo "ses-1795738094588", "mov-1795942703041", "inv-1795912726663-..."
export function extractTimestampFromId(id?: string): number {
  if (!id) return 0
  const m = String(id).match(/(\d{13})/)
  if (!m) return 0
  const ts = Number(m[1])
  return ts > 1700000000000 ? ts : 0
}

// Formatear fecha y hora real colombiana (DD/MM/YYYY hh:mm a. m./p. m.) para que los cuadres de días distintos NUNCA digan todos "Hoy"
export function formatRealDateTimeCO(dateOrTs: Date | number = new Date()): string {
  const d = typeof dateOrTs === 'number' ? new Date(dateOrTs) : dateOrTs
  const datePart = d.toLocaleDateString('es-CO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
  const timePart = d.toLocaleTimeString('es-CO', {
    hour: '2-digit',
    minute: '2-digit',
  })
  return `${datePart} ${timePart}`
}

// Snapshot real recuperado del 18 y 19 de noviembre (6 productos reales, 15 facturas cerradas, 23 movimientos, 2 cierres de turno, caja activa $122.500/$362.500, 7 descuentos y foto de perfil)
const RECOVERED_NOV18_19_SNAPSHOT = recoveredYisusSnapshotRaw as unknown as FullBarCloudSnapshot

export interface PreChangeRestorePoint {
  id: string
  createdAt: string
  reason: string
  accountEmail?: string
  barName?: string
  businessId?: string
  productsCount: number
  closedSalesCount: number
  snapshot: FullBarCloudSnapshot
}

const RESTORE_POINTS_STORAGE_KEY = 'ROCK_BAR_RESTORE_POINTS_V1'

// Guardar automáticamente una copia de seguridad (Punto de Restauración) antes de cualquier cambio o sincronización
export function savePreChangeRestorePoint(reason: string): PreChangeRestorePoint | null {
  if (typeof window === 'undefined') return null
  try {
    const snap = buildLocalFullSnapshot()
    if (!snap || !snap.barData) return null
    const prodCount = snap.barData.products?.length || 0
    const salesCount = snap.barData.closedSales?.length || 0
    if (prodCount === 0 && salesCount === 0) return null

    const rawList = localStorage.getItem(RESTORE_POINTS_STORAGE_KEY)
    const list: PreChangeRestorePoint[] = rawList ? JSON.parse(rawList) : []

    const point: PreChangeRestorePoint = {
      id: `rp-${Date.now()}`,
      createdAt: new Date().toISOString(),
      reason,
      accountEmail: snap.ownerUser?.email,
      barName: snap.barData.settings?.barName || snap.ownerUser?.barName,
      businessId: snap.businessId,
      productsCount: prodCount,
      closedSalesCount: salesCount,
      snapshot: snap,
    }

    const updated = [point, ...list].slice(0, 15)
    localStorage.setItem(RESTORE_POINTS_STORAGE_KEY, JSON.stringify(updated))
    return point
  } catch {
    return null
  }
}

// Obtener el punto de restauración más completo guardado en este PC (priorizando mayor número de ventas cerradas y productos)
export function getRichestLocalRestorePoint(): PreChangeRestorePoint | null {
  if (typeof window === 'undefined') return null
  try {
    const rawList = localStorage.getItem(RESTORE_POINTS_STORAGE_KEY)
    if (!rawList) return null
    const list: PreChangeRestorePoint[] = JSON.parse(rawList)
    if (!Array.isArray(list) || list.length === 0) return null
    const sorted = [...list].sort((a, b) => {
      const salesDiff = (b.closedSalesCount || 0) - (a.closedSalesCount || 0)
      if (salesDiff !== 0) return salesDiff
      const prodDiff = (b.productsCount || 0) - (a.productsCount || 0)
      if (prodDiff !== 0) return prodDiff
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    })
    return sorted[0] || null
  } catch {
    return null
  }
}

// Restaurar en 1 clic el estado más completo guardado en este PC y subirlo a la nube
export async function restoreRichestLocalBackup(): Promise<{
  restored: boolean
  salesCount: number
  productsCount: number
}> {
  if (typeof window === 'undefined') return { restored: false, salesCount: 0, productsCount: 0 }
  try {
    const bestPoint = getRichestLocalRestorePoint()
    const baseSnap = RECOVERED_NOV18_19_SNAPSHOT
    const bestPointSales = bestPoint?.snapshot?.barData?.closedSales?.length || 0
    const baseSnapSales = baseSnap?.barData?.closedSales?.length || 0

    const chosenSnap: FullBarCloudSnapshot =
      bestPoint && bestPoint.snapshot && bestPointSales >= baseSnapSales
        ? JSON.parse(JSON.stringify(bestPoint.snapshot))
        : JSON.parse(JSON.stringify(baseSnap))

    chosenSnap.updatedAt = new Date().toISOString()
    chosenSnap.barData.updatedAt = chosenSnap.updatedAt
    if (chosenSnap.barData.settings) {
      chosenSnap.barData.settings.barName =
        chosenSnap.barData.settings.barName && chosenSnap.barData.settings.barName !== 'ROCK BAR'
          ? chosenSnap.barData.settings.barName
          : 'Yisus Bar'
    }

    const str = JSON.stringify(chosenSnap.barData)
    cachedRaw = str
    cachedData = JSON.parse(str)
    localStorage.setItem(STORAGE_KEY, str)
    localStorage.setItem('ROCK_BAR_NOV29_RESTORED_V4', 'done')

    const authInfo = getActiveAuthInfo()
    if (authInfo.businessId) {
      localStorage.setItem(`ROCK_BAR_USER_BACKUP_${authInfo.businessId}`, str)
    }
    if (authInfo.email) {
      localStorage.setItem(`ROCK_BAR_USER_BACKUP_${authInfo.email}`, str)
    }

    listeners.forEach((listener) => {
      try {
        listener()
      } catch {
        // Ignorar error de listener
      }
    })
    window.dispatchEvent(new Event('rock_bar_state_updated'))

    await pushCloudRelaySnapshot(chosenSnap).catch(() => false)
    return {
      restored: true,
      salesCount: chosenSnap.barData.closedSales?.length || 0,
      productsCount: chosenSnap.barData.products?.length || 0,
    }
  } catch {
    return { restored: false, salesCount: 0, productsCount: 0 }
  }
}

// Exportar y respaldar TODAS las cuentas registradas en el sistema (Archivo .JSON + Punto de Restauración + Bóveda Cloud)
export async function exportAllRegisteredAccountsBackup(reason = 'Respaldo Manual Pre-Cambio'): Promise<boolean> {
  if (typeof window === 'undefined') return false
  try {
    savePreChangeRestorePoint(reason)
    const currentSnap = buildLocalFullSnapshot()
    const usersRaw = localStorage.getItem('ROCK_BAR_USERS_STORE_V2')
    const allUsers: AuthUser[] = usersRaw ? JSON.parse(usersRaw) : []
    const restorePointsRaw = localStorage.getItem(RESTORE_POINTS_STORAGE_KEY)
    const restorePoints: PreChangeRestorePoint[] = restorePointsRaw ? JSON.parse(restorePointsRaw) : []

    const perAccountBackups: Record<string, BarData> = {}
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (k && k.startsWith('ROCK_BAR_USER_BACKUP_')) {
        try {
          const val = localStorage.getItem(k)
          if (val) perAccountBackups[k] = JSON.parse(val)
        } catch {
          // Ignorar entrada inválida
        }
      }
    }

    const masterBundle = {
      backupVersion: 1,
      createdAt: new Date().toISOString(),
      reason,
      activeSnapshot: currentSnap,
      registeredUsers: allUsers,
      perAccountBackups,
      restorePoints,
    }

    const jsonStr = JSON.stringify(masterBundle, null, 2)

    // 1. Subir también a la bóveda en la nube
    if (currentSnap) {
      pushCloudRelaySnapshot(currentSnap).catch(() => {})
      fetch('https://ntfy.sh/rockbar_v3_vault_backups', {
        method: 'PUT',
        headers: { Filename: 'master_accounts_backup.json' },
        body: jsonStr,
      }).catch(() => {})
    }

    // 2. Descargar el archivo JSON en el computador del usuario
    const blob = new Blob([jsonStr], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    const dateTag = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
    a.href = url
    a.download = `backup-todas-las-cuentas-${dateTag}.json`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
    return true
  } catch (err) {
    console.warn('Error exportando backup maestro de cuentas:', err)
    return false
  }
}

function getActiveAuthInfo(): { email?: string; businessId?: string; barName?: string; name?: string } {
  if (typeof window === 'undefined') return {}
  try {
    const authRaw = localStorage.getItem('ROCK_BAR_AUTH_SESSION_V1')
    if (!authRaw) return {}
    const auth = JSON.parse(authRaw)
    const u = auth?.user
    if (!u) return {}
    const roleMatch = typeof u.roleTitle === 'string' ? u.roleTitle.match(/\(([^)]+)\)/) : null
    const inferredBarName =
      u.barName && u.barName !== 'ROCK BAR'
        ? u.barName
        : roleMatch && roleMatch[1]
        ? roleMatch[1]
        : u.barName
    return {
      email: u.email?.toLowerCase(),
      businessId: u.businessId,
      barName: inferredBarName,
      name: u.name,
    }
  } catch {
    return {}
  }
}

export function loadBarData(): BarData {
  if (typeof window === 'undefined') return DEFAULT_BAR_DATA
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_BAR_DATA))
      cachedRaw = JSON.stringify(DEFAULT_BAR_DATA)
      cachedData = DEFAULT_BAR_DATA
      return cachedData
    }
    if (raw === cachedRaw && cachedData) {
      return cachedData
    }
    cachedRaw = raw
    const parsed = JSON.parse(raw) as BarData

    if (!parsed.products) {
      parsed.products = []
    }
    if (!parsed.categories || !Array.isArray(parsed.categories) || parsed.categories.length === 0) {
      parsed.categories = [...DEFAULT_CATEGORIES]
    }
    // Asegurar que los descuentos predeterminados siempre se mantengan junto con los creados por el local
    if (!parsed.discounts || !Array.isArray(parsed.discounts) || parsed.discounts.length === 0) {
      parsed.discounts = [...PRESET_DISCOUNTS]
    } else {
      const existingMap = new Map(parsed.discounts.map((d) => [d.id, d]))
      const mergedPresets = PRESET_DISCOUNTS.map((preset) => {
        const saved = existingMap.get(preset.id)
        return saved ? { ...preset, ...saved } : preset
      })
      const customDiscounts = parsed.discounts.filter((d) => !d.isPreset && !PRESET_DISCOUNTS.some((p) => p.id === d.id))
      parsed.discounts = [...mergedPresets, ...customDiscounts]
    }
    if (!parsed.sessions) {
      parsed.sessions = []
    }
    if (!parsed.suppliers) {
      parsed.suppliers = []
    }
    if (!parsed.purchases) {
      parsed.purchases = []
    }
    if (!parsed.inventoryMovements) {
      parsed.inventoryMovements = []
    }
    if (!parsed.closedSales) {
      parsed.closedSales = []
    }
    if (!parsed.settings) {
      parsed.settings = DEFAULT_SETTINGS
    } else {
      parsed.settings = {
        ...DEFAULT_SETTINGS,
        ...parsed.settings,
      }
    }

    // Recuperación automática del estado más completo (Puntos de Restauración locales + Snapshot del 29 de noviembre con 56 ventas y 15 productos)
    const authInfo = getActiveAuthInfo()
    let wasRecovered = false

    const isYisusOwner =
      authInfo.email === 'jesusrome1302@gmail.com' ||
      authInfo.businessId === '2151228e-d35e-470a-930f-59ca9b79f8bd' ||
      authInfo.barName?.toLowerCase().includes('yisus') ||
      parsed.operatorName === 'Jesus Arias'

    const hasOldPlaceholderProducts = parsed.products.some((p) =>
      String(p.id || '').startsWith('yisus-prod-')
    )
    const nov29RestoredFlag = localStorage.getItem('ROCK_BAR_NOV29_RESTORED_V4') === 'done'
    const richestLocalPoint = getRichestLocalRestorePoint()
    const richestPointSales = richestLocalPoint?.snapshot?.barData?.closedSales?.length || 0
    const bundledSales = RECOVERED_NOV18_19_SNAPSHOT.barData?.closedSales?.length || 0
    const maxAvailableSales = Math.max(richestPointSales, isYisusOwner ? bundledSales : 0)
    const currentSales = parsed.closedSales?.length || 0

    // Si este PC fue sobrescrito por un estado viejo con menos ventas que su propio Punto de Restauración o que el snapshot del 29 de nov:
    if (
      (richestLocalPoint && currentSales < richestPointSales) ||
      (isYisusOwner &&
        (parsed.products.length === 0 ||
          hasOldPlaceholderProducts ||
          (currentSales < maxAvailableSales && !nov29RestoredFlag)))
    ) {
      const hadLocalRestorePoint = Boolean(richestLocalPoint && richestPointSales >= currentSales && richestPointSales > 15)
      const sourceSnap =
        richestLocalPoint && richestPointSales >= (isYisusOwner ? bundledSales : 0)
          ? richestLocalPoint.snapshot
          : RECOVERED_NOV18_19_SNAPSHOT

      const realBarData = JSON.parse(
        JSON.stringify(sourceSnap.barData)
      ) as BarData

      parsed.products = realBarData.products || []
      parsed.closedSales = realBarData.closedSales || []
      parsed.movements = realBarData.movements || []
      parsed.inventoryMovements = realBarData.inventoryMovements || []
      parsed.cash = realBarData.cash || parsed.cash
      parsed.sessions = realBarData.sessions || []
      parsed.discounts = realBarData.discounts || parsed.discounts
      parsed.categories = realBarData.categories || parsed.categories
      parsed.tables = realBarData.tables || parsed.tables
      parsed.operatorName = authInfo.name || realBarData.operatorName || 'Jesus Arias'
      parsed.settings = {
        ...parsed.settings,
        ...(realBarData.settings || {}),
        barName: authInfo.barName && authInfo.barName !== 'ROCK BAR' ? authInfo.barName : 'Yisus Bar',
      }
      // IMPORTANTE: Si es un dispositivo nuevo sin puntos de restauración propios, dejamos updatedAt = undefined
      // para que SIEMPRE descargue primero de la nube y NUNCA suba datos viejos encima del PC principal
      parsed.updatedAt = hadLocalRestorePoint ? new Date().toISOString() : undefined

      // Restaurar también la foto original en la sesión activa del propietario
      try {
        const authRaw = localStorage.getItem('ROCK_BAR_AUTH_SESSION_V1')
        if (authRaw) {
          const authObj = JSON.parse(authRaw)
          if (authObj?.user) {
            if (sourceSnap.ownerUser?.photoUrl) {
              authObj.user.photoUrl = sourceSnap.ownerUser.photoUrl
            }
            authObj.user.barName = parsed.settings.barName
            localStorage.setItem('ROCK_BAR_AUTH_SESSION_V1', JSON.stringify(authObj))
          }
        }
      } catch {
        // Ignorar error actualizando foto en sesión
      }

      localStorage.setItem('ROCK_BAR_NOV29_RESTORED_V4', 'done')
      wasRecovered = true
    } else if (parsed.products.length === 0) {
      const backupKey = authInfo.businessId
        ? `ROCK_BAR_USER_BACKUP_${authInfo.businessId}`
        : authInfo.email
        ? `ROCK_BAR_USER_BACKUP_${authInfo.email}`
        : null
      if (backupKey) {
        try {
          const backupRaw = localStorage.getItem(backupKey)
          if (backupRaw) {
            const backupData = JSON.parse(backupRaw) as BarData
            if (backupData.products && backupData.products.length > 0) {
              parsed.products = backupData.products
              if (backupData.closedSales && backupData.closedSales.length > 0) parsed.closedSales = backupData.closedSales
              if (backupData.movements && backupData.movements.length > 0) parsed.movements = backupData.movements
              if (backupData.sessions && backupData.sessions.length > 0) parsed.sessions = backupData.sessions
              if (backupData.cash) parsed.cash = backupData.cash
              if (backupData.categories && backupData.categories.length > 0) parsed.categories = backupData.categories
              if (backupData.discounts && backupData.discounts.length > 0) parsed.discounts = backupData.discounts
              if (backupData.promotions && backupData.promotions.length > 0) parsed.promotions = backupData.promotions
              if (backupData.inventoryMovements && backupData.inventoryMovements.length > 0) {
                parsed.inventoryMovements = backupData.inventoryMovements
              }
              if (backupData.settings) parsed.settings = { ...parsed.settings, ...backupData.settings }
              if (backupData.operatorName && backupData.operatorName !== 'Administrador') {
                parsed.operatorName = backupData.operatorName
              }
              wasRecovered = true
            }
          }
        } catch {
          // Ignorar error de lectura de backup
        }
      }
    }

    if (
      authInfo.barName &&
      authInfo.barName !== 'ROCK BAR' &&
      (!parsed.settings.barName || parsed.settings.barName === 'ROCK BAR')
    ) {
      parsed.settings.barName = authInfo.barName
      if (parsed.operatorName === 'Administrador' && authInfo.name) {
        parsed.operatorName = authInfo.name
      }
      wasRecovered = true
    }

    // Normalizar inventario dual (nevera y bodega) si faltan propiedades
    if (parsed.products && Array.isArray(parsed.products)) {
      parsed.products = parsed.products.map((p: ProductState) => {
        const hasNevera = p.stock_nevera !== undefined && p.stock_nevera !== null
        const hasBodega = p.stock_bodega !== undefined && p.stock_bodega !== null
        if (hasNevera && hasBodega) {
          return {
            ...p,
            stock: (p.stock_nevera || 0) + (p.stock_bodega || 0),
          }
        }
        const total = p.stock ?? 0
        const isBeerOrCold = p.category === 'Cervezas' || p.category === 'Sin Alcohol'
        const nev = isBeerOrCold ? Math.min(total, Math.ceil(total * 0.4)) : total
        const bod = Math.max(0, total - nev)
        const minNev = p.min_stock_nevera ?? Math.max(2, Math.floor((p.min_stock || 10) / 2))
        return {
          ...p,
          stock: nev + bod,
          stock_nevera: nev,
          stock_bodega: bod,
          min_stock_nevera: minNev,
        }
      })
    }

    // Normalizar mesas para evitar ítems duplicados con el mismo productId o residuos al cerrar/abrir mesa
    if (parsed.tables && Array.isArray(parsed.tables)) {
      parsed.tables = parsed.tables.map((t: TableState) => {
        if (t.status === 'available' && (!t.paid || t.paid === 0) && (!t.total || t.total === 0)) {
          return {
            ...t,
            items: [],
            payments: [],
            total: 0,
            paid: 0,
            pending: 0,
          }
        }
        // Consolidar ítems que tengan tanto el mismo productId como el mismo unitPrice
        // (permitiendo que coexistan en la misma mesa las unidades con descuento y las unidades a precio normal)
        const mergedMap = new Map<string, OrderItemState>()
        for (const it of t.items || []) {
          const itemKey = `${it.productId}__${it.unitPrice}`
          const existing = mergedMap.get(itemKey)
          if (existing) {
            const newQty = existing.quantity + it.quantity
            mergedMap.set(itemKey, {
              ...existing,
              quantity: newQty,
              subtotal: newQty * existing.unitPrice,
            })
          } else {
            mergedMap.set(itemKey, {
              ...it,
              subtotal: it.quantity * it.unitPrice,
            })
          }
        }
        const cleanItems = Array.from(mergedMap.values())
        const cleanTotal = cleanItems.reduce((acc, it) => acc + it.subtotal, 0)
        const cleanPaid = t.paid || 0
        return {
          ...t,
          items: cleanItems,
          total: cleanTotal,
          paid: cleanPaid,
          pending: Math.max(0, cleanTotal - cleanPaid),
        }
      })
    }

    // Normalizar fechas reales de todos los Cuadres de Caja (sessions), Turno Activo (cash), Movimientos (movements) y Kardex
    // Reemplaza textos ambiguos como "Hoy, 07:13 p. m." o solo hora "03:58 a. m." por la fecha real exacta (DD/MM/YYYY hh:mm) extraída de su ID
    let datesNormalized = false
    const closeMovements = (parsed.movements || [])
      .filter((m) => m.category === 'Arqueo de Cierre')
      .map((m) => ({ id: m.id, ts: extractTimestampFromId(m.id) }))
      .filter((m) => m.ts > 0)
      .sort((a, b) => a.ts - b.ts)

    const sessionWindows: Array<{ id: string; openTs: number; closeTs: number }> = []

    if (Array.isArray(parsed.sessions)) {
      const sortedSessionsAsc = [...parsed.sessions]
        .map((s) => ({ s, openTs: extractTimestampFromId(s.id) }))
        .sort((a, b) => a.openTs - b.openTs)

      const closeTsBySessionId = new Map<string, number>()
      for (let i = 0; i < sortedSessionsAsc.length; i++) {
        const cur = sortedSessionsAsc[i]
        const nextOpenTs = sortedSessionsAsc[i + 1]?.openTs || Infinity
        if (cur.openTs > 0) {
          const matchingClose = closeMovements.find(
            (cm) => cm.ts >= cur.openTs && cm.ts <= nextOpenTs + 5000
          )
          const resolvedCloseTs =
            matchingClose?.ts ||
            (nextOpenTs < Infinity ? nextOpenTs - 15000 : cur.openTs + 6 * 3600 * 1000)
          closeTsBySessionId.set(cur.s.id, resolvedCloseTs)
          sessionWindows.push({
            id: cur.s.id,
            openTs: cur.openTs,
            closeTs: resolvedCloseTs,
          })
        }
      }

      parsed.sessions = parsed.sessions.map((s) => {
        const openTs = extractTimestampFromId(s.id)
        let newOpenedAt = s.openedAt || ''
        let newClosedAt = s.closedAt || ''

        if (openTs > 0 && (!newOpenedAt || newOpenedAt.startsWith('Hoy') || !newOpenedAt.includes('/'))) {
          newOpenedAt = formatRealDateTimeCO(openTs)
          datesNormalized = true
        }
        if (
          s.status === 'closed' &&
          (!newClosedAt || newClosedAt.startsWith('Hoy') || !newClosedAt.includes('/'))
        ) {
          const cTs = closeTsBySessionId.get(s.id)
          if (cTs && cTs > 0) {
            newClosedAt = formatRealDateTimeCO(cTs)
            datesNormalized = true
          }
        }
        return {
          ...s,
          openedAt: newOpenedAt,
          closedAt: newClosedAt || s.closedAt,
        }
      })
    }

    if (parsed.cash) {
      const activeOpenTs = extractTimestampFromId(parsed.cash.currentSessionId)
      if (activeOpenTs > 0) {
        sessionWindows.push({
          id: parsed.cash.currentSessionId!,
          openTs: activeOpenTs,
          closeTs: Infinity,
        })
        if (
          !parsed.cash.openedAt ||
          parsed.cash.openedAt.startsWith('Hoy') ||
          !parsed.cash.openedAt.includes('/')
        ) {
          parsed.cash.openedAt = formatRealDateTimeCO(activeOpenTs)
          datesNormalized = true
        }
      }
    }

    if (Array.isArray(parsed.movements)) {
      parsed.movements = parsed.movements.map((m) => {
        const movTs = extractTimestampFromId(m.id)
        let nextTime = m.time || ''
        let nextSessionId = m.sessionId
        if (movTs > 0 && (!nextTime || nextTime.startsWith('Hoy') || !nextTime.includes('/'))) {
          nextTime = formatRealDateTimeCO(movTs)
          datesNormalized = true
        }
        if (!nextSessionId && movTs > 0 && sessionWindows.length > 0) {
          const matchedWin = sessionWindows.find(
            (w) => movTs >= w.openTs - 2000 && movTs <= w.closeTs + 2000
          )
          if (matchedWin) {
            nextSessionId = matchedWin.id
            datesNormalized = true
          }
        }
        return {
          ...m,
          time: nextTime,
          sessionId: nextSessionId,
        }
      })
    }

    if (Array.isArray(parsed.inventoryMovements)) {
      parsed.inventoryMovements = parsed.inventoryMovements.map((inv) => {
        const invTs = extractTimestampFromId(inv.id)
        if (invTs > 0 && (!inv.time || inv.time.startsWith('Hoy') || !inv.time.includes('/'))) {
          datesNormalized = true
          return {
            ...inv,
            time: formatRealDateTimeCO(invTs),
          }
        }
        return inv
      })
    }

    if (wasRecovered || datesNormalized) {
      const recoveredStr = JSON.stringify(parsed)
      cachedRaw = recoveredStr
      localStorage.setItem(STORAGE_KEY, recoveredStr)
    }

    cachedData = parsed
    return cachedData
  } catch {
    return DEFAULT_BAR_DATA
  }
}

// Construir el snapshot COMPLETO del bar en este equipo (Perfil + Empleados + Mesas + Comandas + Caja + Productos + Nevera/Bodega + Kardex + Descuentos + Configuración + Foto)
export function buildLocalFullSnapshot(): FullBarCloudSnapshot | null {
  if (typeof window === 'undefined') return null
  try {
    const authRaw = localStorage.getItem('ROCK_BAR_AUTH_SESSION_V1')
    if (!authRaw) return null
    const auth = JSON.parse(authRaw)
    const activeUser: AuthUser | undefined = auth?.user
    if (!activeUser) return null

    const localData = loadBarData()

    // Sincronizar foto y nombre del bar entre sesión y settings
    if (activeUser.photoUrl && localData.settings && !localData.settings.logoUrl) {
      localData.settings.logoUrl = activeUser.photoUrl
    } else if (localData.settings?.logoUrl && !activeUser.photoUrl) {
      activeUser.photoUrl = localData.settings.logoUrl
    }

    if (
      localData.settings?.barName &&
      localData.settings.barName !== 'ROCK BAR' &&
      !activeUser.barName
    ) {
      activeUser.barName = localData.settings.barName
    }

    let barUsers: AuthUser[] = [activeUser]
    try {
      const usersRaw = localStorage.getItem('ROCK_BAR_USERS_STORE_V2')
      if (usersRaw) {
        const parsedUsers = JSON.parse(usersRaw)
        if (Array.isArray(parsedUsers) && parsedUsers.length > 0) {
          barUsers = parsedUsers
        }
      }
    } catch {
      // Usar solo activeUser
    }

    let deletedAccounts = []
    try {
      const delRaw = localStorage.getItem('ROCK_BAR_DELETED_ACCOUNTS_V1')
      if (delRaw) {
        const parsedDel = JSON.parse(delRaw)
        if (Array.isArray(parsedDel)) deletedAccounts = parsedDel
      }
    } catch {
      // Ignorar
    }

    const ownerUser =
      barUsers.find((u) => u.role === 'owner') || activeUser
    const bizId =
      activeUser.businessId || ownerUser.businessId || generateUuidV4()

    const nowIso = localData.updatedAt || new Date().toISOString()

    return {
      version: 3,
      updatedAt: nowIso,
      richnessScore: calculateBarDataRichness(localData),
      businessId: bizId,
      ownerUser: {
        ...ownerUser,
        businessId: bizId,
        barName:
          localData.settings?.barName || ownerUser.barName || 'MI BAR',
        photoUrl:
          localData.settings?.logoUrl || ownerUser.photoUrl,
      },
      barUsers: barUsers.map((u) => ({
        ...u,
        businessId: bizId,
        barName:
          localData.settings?.barName || u.barName || ownerUser.barName,
      })),
      barData: {
        ...localData,
        updatedAt: nowIso,
      },
      deletedAccounts,
    }
  } catch (err) {
    console.warn('Error construyendo snapshot completo local:', err)
    return null
  }
}

// Aplicar un snapshot COMPLETO proveniente de la nube en este computador (Portátil o PC de Mesa)
export function applyFullCloudSnapshotLocally(
  snapshot: FullBarCloudSnapshot,
  updateActiveSession = true
): void {
  if (typeof window === 'undefined' || !snapshot || !snapshot.barData) return
  try {
    // 1. Actualizar usuarios y empleados del bar (ROCK_BAR_USERS_STORE_V2)
    if (Array.isArray(snapshot.barUsers) && snapshot.barUsers.length > 0) {
      localStorage.setItem(
        'ROCK_BAR_USERS_STORE_V2',
        JSON.stringify(snapshot.barUsers)
      )
      window.dispatchEvent(new Event('rock_bar_users_updated'))
    }

    // 2. Actualizar historial de cuentas eliminadas si viene incluido
    if (
      Array.isArray(snapshot.deletedAccounts) &&
      snapshot.deletedAccounts.length > 0
    ) {
      localStorage.setItem(
        'ROCK_BAR_DELETED_ACCOUNTS_V1',
        JSON.stringify(snapshot.deletedAccounts)
      )
    }

    // 3. Actualizar sesión activa del usuario (ROCK_BAR_AUTH_SESSION_V1) con foto, nombre del bar y businessId unificado
    if (updateActiveSession && snapshot.ownerUser) {
      const authRaw = localStorage.getItem('ROCK_BAR_AUTH_SESSION_V1')
      const currentAuth = authRaw ? JSON.parse(authRaw) : null
      const currentUser: AuthUser | null = currentAuth?.user || null

      const matchingMember =
        currentUser && Array.isArray(snapshot.barUsers)
          ? snapshot.barUsers.find(
              (u) =>
                u.id === currentUser.id ||
                (u.email &&
                  currentUser.email &&
                  u.email.toLowerCase() === currentUser.email.toLowerCase()) ||
                (u.name &&
                  currentUser.name &&
                  u.name.toLowerCase() === currentUser.name.toLowerCase())
            )
          : null

      const targetUser: AuthUser = matchingMember || snapshot.ownerUser
      const enrichedUser: AuthUser = {
        ...targetUser,
        businessId: snapshot.businessId || targetUser.businessId,
        barName:
          snapshot.barData.settings?.barName ||
          targetUser.barName ||
          snapshot.ownerUser.barName,
        photoUrl:
          snapshot.barData.settings?.logoUrl ||
          targetUser.photoUrl ||
          snapshot.ownerUser.photoUrl,
      }

      localStorage.setItem(
        'ROCK_BAR_AUTH_SESSION_V1',
        JSON.stringify({
          user: enrichedUser,
          isAuthenticated: true,
        })
      )
      localStorage.setItem('userRole', enrichedUser.role)
      localStorage.setItem('userName', enrichedUser.name)
      window.dispatchEvent(new Event('rock_bar_auth_updated'))
    }

    // 4. Aplicar el estado operativo completo del bar (Mesas, Comandas, Caja, Productos, Nevera/Bodega, Kardex, Descuentos, Configuración)
    applyCloudBarDataLocally(snapshot.barData)
  } catch (err) {
    console.warn('Error en applyFullCloudSnapshotLocally:', err)
  }
}

let relayPushTimer: ReturnType<typeof setTimeout> | null = null

// Programar subida automática del snapshot completo al Cloud Relay (con debounce de 700ms y bloqueo de estados vacíos sin productos)
export function scheduleCloudRelayPush(): void {
  if (typeof window === 'undefined') return
  if (relayPushTimer) {
    clearTimeout(relayPushTimer)
  }
  relayPushTimer = setTimeout(() => {
    const snap = buildLocalFullSnapshot()
    // NUNCA subir automáticamente un snapshot con 0 productos y nombre ROCK BAR por defecto para no contaminar el Cloud Relay
    const hasProducts = (snap?.barData?.products?.length || 0) > 0
    const hasCustomBar =
      Boolean(snap?.barData?.settings?.barName) &&
      snap?.barData?.settings?.barName?.trim().toUpperCase() !== 'ROCK BAR'
    if (snap && snap.richnessScore > 20 && (hasProducts || hasCustomBar)) {
      pushCloudRelaySnapshot(snap).catch(() => {})
    }
  }, 3000)
}

// Aplicar datos provenientes de la nube localmente sin disparar un guardado redundante (protegiendo productos locales contra estados vacíos)
export function applyCloudBarDataLocally(cloudData: BarData): void {
  if (typeof window === 'undefined' || !cloudData) return
  try {
    const currentLocal = cachedData
    const localProdCount = currentLocal?.products?.length || 0
    const cloudProdCount = cloudData.products?.length || 0
    const localSalesCount = currentLocal?.closedSales?.length || 0
    const cloudSalesCount = cloudData.closedSales?.length || 0
    const cloudHasPlaceholders = (cloudData.products || []).some((p) =>
      String(p.id || '').startsWith('yisus-prod-')
    )

    // Si localmente tenemos más ventas cerradas o más productos reales que el paquete entrante de la nube, NUNCA permitir que un estado más viejo o más pobre sobrescriba este PC
    if (
      (localProdCount > 0 && cloudProdCount === 0) ||
      (localSalesCount > 0 && cloudSalesCount < localSalesCount) ||
      (localSalesCount >= cloudSalesCount && localProdCount > cloudProdCount) ||
      (localSalesCount > 0 && cloudHasPlaceholders)
    ) {
      return
    }

    // Guardar punto de restauración automático antes de aplicar cualquier cambio proveniente de la nube
    savePreChangeRestorePoint('Auto-Backup antes de sincronización Cloud')

    const safeData: BarData = {
      ...cloudData,
      settings: {
        ...DEFAULT_SETTINGS,
        ...(currentLocal?.settings || {}),
        ...(cloudData.settings || {}),
        barName:
          cloudData.settings?.barName && cloudData.settings.barName !== 'ROCK BAR'
            ? cloudData.settings.barName
            : currentLocal?.settings?.barName && currentLocal.settings.barName !== 'ROCK BAR'
            ? currentLocal.settings.barName
            : getActiveAuthInfo().barName || 'ROCK BAR',
      },
    }

    const str = JSON.stringify(safeData)
    cachedRaw = str
    cachedData = JSON.parse(str)
    localStorage.setItem(STORAGE_KEY, str)

    const authInfo = getActiveAuthInfo()
    if (cloudProdCount > 0) {
      if (authInfo.businessId) {
        localStorage.setItem(`ROCK_BAR_USER_BACKUP_${authInfo.businessId}`, str)
      }
      if (authInfo.email) {
        localStorage.setItem(`ROCK_BAR_USER_BACKUP_${authInfo.email}`, str)
      }
    }

    // Sincronizar también la foto/logo y el nombre del bar en la sesión del usuario activo en este navegador
    try {
      const authRaw = localStorage.getItem('ROCK_BAR_AUTH_SESSION_V1')
      if (authRaw) {
        const auth = JSON.parse(authRaw)
        if (auth && auth.user) {
          let authChanged = false
          if (cloudData.settings?.logoUrl && auth.user.photoUrl !== cloudData.settings.logoUrl) {
            auth.user.photoUrl = cloudData.settings.logoUrl
            authChanged = true
          }
          if (
            cloudData.settings?.barName &&
            cloudData.settings.barName !== 'ROCK BAR' &&
            auth.user.barName !== cloudData.settings.barName
          ) {
            auth.user.barName = cloudData.settings.barName
            authChanged = true
          }
          if (authChanged) {
            localStorage.setItem('ROCK_BAR_AUTH_SESSION_V1', JSON.stringify(auth))
            window.dispatchEvent(new Event('rock_bar_auth_updated'))
          }
        }
      }
    } catch {
      // Ignorar error actualizando auth local
    }

    listeners.forEach((listener) => {
      try {
        listener()
      } catch {
        // Ignorar listener fallido
      }
    })
    window.dispatchEvent(new Event('rock_bar_state_updated'))
  } catch (err) {
    console.warn('Error aplicando datos de la nube localmente:', err)
  }
}

export function saveBarData(data: BarData): void {
  if (typeof window === 'undefined') return
  try {
    const nowIso = new Date().toISOString()
    data.updatedAt = nowIso

    // Asegurar que si el usuario tiene foto en su perfil y aún no está en settings.logoUrl, viaje en bar_data
    try {
      const authRaw = localStorage.getItem('ROCK_BAR_AUTH_SESSION_V1')
      if (authRaw) {
        const auth = JSON.parse(authRaw)
        if (auth?.user?.photoUrl && data.settings && !data.settings.logoUrl) {
          data.settings.logoUrl = auth.user.photoUrl
        }
      }
    } catch {
      // Ignorar error leyendo foto de sesión
    }

    const str = JSON.stringify(data)
    cachedRaw = str
    // Clonación para garantizar nueva identidad de objeto y disparo inmediato en useSyncExternalStore
    cachedData = JSON.parse(str)
    localStorage.setItem(STORAGE_KEY, str)

    // Respaldo aislado por usuario cuando tiene productos reales
    const authInfo = getActiveAuthInfo()
    if (data.products && data.products.length > 0) {
      if (authInfo.businessId) {
        localStorage.setItem(`ROCK_BAR_USER_BACKUP_${authInfo.businessId}`, str)
      }
      if (authInfo.email) {
        localStorage.setItem(`ROCK_BAR_USER_BACKUP_${authInfo.email}`, str)
      }
    }

    // Notificación sincrónica a componentes React
    listeners.forEach((listener) => {
      try {
        listener()
      } catch {
        // Ignorar listener fallido
      }
    })

    window.dispatchEvent(new Event('rock_bar_state_updated'))

    // Sincronización en segundo plano con la nube (Cloud Relay Siempre Activo + Supabase) para soporte multi-dispositivo total (Portátil <-> PC de Mesa)
    scheduleCloudRelayPush()
    try {
      const authRaw = localStorage.getItem('ROCK_BAR_AUTH_SESSION_V1')
      if (authRaw) {
        const auth = JSON.parse(authRaw)
        const businessId = auth?.user?.businessId || ''
        saveCloudBarData(businessId, data).catch(() => {})
      }
    } catch {
      // Ignorar error al leer auth
    }
  } catch {
    // Ignorar cuota de localStorage
  }
}

let isSyncingInProgress = false

// Sincronización inteligente bidireccional COMPLETA (Todo el Bar: Perfil, Usuarios, Mesas, Comandas, Caja, Productos, Kardex, Descuentos y Configuración)
export async function smartSyncWithCloud(options?: {
  forcePush?: boolean
  forcePull?: boolean
}): Promise<{
  synced: boolean
  action: 'pushed' | 'pulled' | 'up-to-date' | 'offline'
  businessId?: string
}> {
  if (typeof window === 'undefined') {
    return { synced: false, action: 'offline' }
  }
  if (isSyncingInProgress && !options?.forcePush && !options?.forcePull) {
    return { synced: true, action: 'up-to-date' }
  }

  isSyncingInProgress = true
  try {
    const localSnapshot = buildLocalFullSnapshot()
    if (!localSnapshot) {
      return { synced: false, action: 'offline' }
    }

    const activeUser = localSnapshot.ownerUser
    const localData = localSnapshot.barData
    const localScore = calculateBarDataRichness(localData)

    // 1. Si el usuario solicitó explícitamente SUBIR TODO desde este equipo (ej. Portátil -> Nube)
    if (options?.forcePush) {
      localSnapshot.updatedAt = new Date().toISOString()
      localSnapshot.barData.updatedAt = localSnapshot.updatedAt
      const relayOk = await pushCloudRelaySnapshot(localSnapshot)
      const supaOk = await saveCloudBarData(
        localSnapshot.businessId,
        localSnapshot.barData
      ).catch(() => false)
      return {
        synced: relayOk || supaOk,
        action: relayOk || supaOk ? 'pushed' : 'offline',
        businessId: localSnapshot.businessId,
      }
    }

    // 2. Consultar en paralelo el Cloud Relay siempre activo y Supabase (si está activo)
    const [relaySnapshot, supaResolved] = await Promise.all([
      pullCloudRelaySnapshot({
        email: activeUser.email,
        barName: localData.settings?.barName || activeUser.barName,
        userName: activeUser.name,
        businessId: activeUser.businessId,
        allowAnyIfEmpty: localScore <= 20 || Boolean(options?.forcePull),
      }).catch(() => null),
      resolveOrEnsureCloudAccount({
        user: activeUser,
        currentBarData: localData,
      }).catch(() => ({
        account: null,
        cloudBarData: null,
        cloudUpdatedAt: undefined,
        allMatchedBusinessIds: [],
      })),
    ])

    const relayProductsCount = relaySnapshot?.barData?.products?.length || 0
    const supaProductsCount = supaResolved.cloudBarData?.products?.length || 0
    const relayScore = calculateBarDataRichness(relaySnapshot?.barData)
    const supaScore = calculateBarDataRichness(supaResolved.cloudBarData)

    // Elegir la fuente en la nube más completa y reciente (priorizando siempre la que tenga productos reales)
    let bestCloudSnapshot: FullBarCloudSnapshot | null = relaySnapshot
    if (
      supaResolved.cloudBarData &&
      ((supaProductsCount > 0 && relayProductsCount === 0) ||
        (supaProductsCount >= relayProductsCount && supaScore > relayScore))
    ) {
      bestCloudSnapshot = {
        version: 3,
        updatedAt:
          supaResolved.cloudBarData.updatedAt ||
          supaResolved.cloudUpdatedAt ||
          new Date().toISOString(),
        richnessScore: supaScore,
        businessId:
          supaResolved.account?.business_id || localSnapshot.businessId,
        ownerUser: activeUser,
        barUsers: localSnapshot.barUsers,
        barData: supaResolved.cloudBarData,
        deletedAccounts: localSnapshot.deletedAccounts,
      }
    }

    const cloudScore = calculateBarDataRichness(bestCloudSnapshot?.barData)
    const localProdCount = localData.products?.length || 0
    const cloudProdCount = bestCloudSnapshot?.barData?.products?.length || 0

    // 3. Si el usuario solicitó explícitamente TRAER TODO desde la nube a este PC (Nube -> PC de Mesa)
    if (options?.forcePull) {
      if (bestCloudSnapshot && bestCloudSnapshot.barData && (cloudProdCount > 0 || localProdCount === 0)) {
        applyFullCloudSnapshotLocally(bestCloudSnapshot, true)
        return {
          synced: true,
          action: 'pulled',
          businessId: bestCloudSnapshot.businessId,
        }
      }
      return {
        synced: false,
        action: 'offline',
        businessId: localSnapshot.businessId,
      }
    }

    // 4. Modo Automático Inteligente:
    // Caso A: En la nube NO hay productos (cloudProdCount === 0) y este equipo SÍ tiene productos (localProdCount > 0)
    // -> SUBIR inmediatamente TODO el estado local a la nube (y NUNCA descargar el estado vacío de la nube)
    if (!bestCloudSnapshot || (localProdCount > 0 && cloudProdCount === 0) || (localScore > 20 && cloudScore <= 20)) {
      if (localProdCount > 0 || !bestCloudSnapshot) {
        const relayOk = await pushCloudRelaySnapshot(localSnapshot)
        const supaOk = await saveCloudBarData(
          localSnapshot.businessId,
          localSnapshot.barData,
          supaResolved.allMatchedBusinessIds
        ).catch(() => false)
        return {
          synced: relayOk || supaOk,
          action: relayOk || supaOk ? 'pushed' : 'offline',
          businessId: localSnapshot.businessId,
        }
      }
      return {
        synced: true,
        action: 'up-to-date',
        businessId: localSnapshot.businessId,
      }
    }

    // Caso B: Este equipo no tiene productos (o tiene los de recuperación sin updatedAt) y la nube SÍ tiene el snapshot con productos del Portátil
    // -> DESCARGAR inmediatamente TODO el estado de la nube
    if (
      bestCloudSnapshot &&
      cloudProdCount > 0 &&
      (localProdCount === 0 || localScore <= 20 || !localData.updatedAt)
    ) {
      applyFullCloudSnapshotLocally(bestCloudSnapshot, true)
      return {
        synced: true,
        action: 'pulled',
        businessId: bestCloudSnapshot.businessId,
      }
    }

    // Caso C: Ambos equipos ya tienen productos reales (localProdCount > 0 y cloudProdCount > 0)
    // Comparar timestamps updatedAt y nivel de riqueza
    const localTime = localData.updatedAt
      ? new Date(localData.updatedAt).getTime()
      : 0
    const cloudTime = bestCloudSnapshot.updatedAt
      ? new Date(bestCloudSnapshot.updatedAt).getTime()
      : 0

    const localSalesCount = localData.closedSales?.length || 0
    const cloudSalesCount = bestCloudSnapshot.barData?.closedSales?.length || 0

    // Protección estricta contra degradación de datos: si este PC tiene MÁS ventas cerradas que la nube (ej. otro dispositivo abrió datos viejos),
    // SUBIR inmediatamente el estado completo de este PC a la nube y NUNCA descargar el estado con menos ventas
    if (
      localSalesCount > cloudSalesCount ||
      (localSalesCount === cloudSalesCount && localProdCount > cloudProdCount)
    ) {
      const relayOk = await pushCloudRelaySnapshot(localSnapshot)
      const supaOk = await saveCloudBarData(
        localSnapshot.businessId,
        localSnapshot.barData,
        supaResolved.allMatchedBusinessIds
      ).catch(() => false)
      return {
        synced: relayOk || supaOk,
        action: relayOk || supaOk ? 'pushed' : 'offline',
        businessId: localSnapshot.businessId,
      }
    }

    if (
      cloudProdCount > 0 &&
      cloudSalesCount >= localSalesCount &&
      (cloudSalesCount > localSalesCount ||
        cloudTime > localTime + 1500 ||
        (cloudScore > localScore && localTime <= cloudTime))
    ) {
      const cloudStr = JSON.stringify(bestCloudSnapshot.barData)
      const localStr = JSON.stringify(localData)
      if (cloudStr !== localStr) {
        applyFullCloudSnapshotLocally(bestCloudSnapshot, true)
        return {
          synced: true,
          action: 'pulled',
          businessId: bestCloudSnapshot.businessId,
        }
      }
      return {
        synced: true,
        action: 'up-to-date',
        businessId: bestCloudSnapshot.businessId,
      }
    }

    if (localTime > cloudTime + 1500 || localScore > cloudScore) {
      const relayOk = await pushCloudRelaySnapshot(localSnapshot)
      const supaOk = await saveCloudBarData(
        localSnapshot.businessId,
        localSnapshot.barData,
        supaResolved.allMatchedBusinessIds
      ).catch(() => false)
      return {
        synced: relayOk || supaOk,
        action: relayOk || supaOk ? 'pushed' : 'offline',
        businessId: localSnapshot.businessId,
      }
    }

    return {
      synced: true,
      action: 'up-to-date',
      businessId: localSnapshot.businessId,
    }
  } catch (err) {
    console.warn('Error en smartSyncWithCloud:', err)
    return { synced: false, action: 'offline' }
  } finally {
    isSyncingInProgress = false
  }
}

// Sincronizar datos del bar desde la nube (compatible con llamadas existentes)
export async function syncCloudBarData(): Promise<boolean> {
  const res = await smartSyncWithCloud()
  return res.synced
}

export function addProductItem(item: Omit<ProductState, 'id'>): ProductState {
  const data = loadBarData()
  const stockNevera = item.stock_nevera !== undefined ? Number(item.stock_nevera) : (item.stock || 0)
  const stockBodega = item.stock_bodega !== undefined ? Number(item.stock_bodega) : 0
  const totalStock = stockNevera + stockBodega
  const minStockNevera = item.min_stock_nevera !== undefined ? Number(item.min_stock_nevera) : Math.max(2, Math.floor((item.min_stock || 10) / 2))

  const newProduct: ProductState = {
    ...item,
    id: 'prod-' + Date.now(),
    stock_nevera: stockNevera,
    stock_bodega: stockBodega,
    stock: totalStock,
    min_stock_nevera: minStockNevera,
    active: item.active !== undefined ? item.active : true,
  }
  data.products = [newProduct, ...(data.products || INITIAL_PRODUCTS)]
  saveBarData(data)
  return newProduct
}

export function updateProductItem(id: string, updates: Partial<ProductState>): void {
  const data = loadBarData()
  data.products = (data.products || INITIAL_PRODUCTS).map((p) => {
    if (p.id === id) {
      const merged = { ...p, ...updates }
      const stockNevera = merged.stock_nevera !== undefined ? Number(merged.stock_nevera) : (merged.stock || 0)
      const stockBodega = merged.stock_bodega !== undefined ? Number(merged.stock_bodega) : 0
      merged.stock_nevera = Math.max(0, stockNevera)
      merged.stock_bodega = Math.max(0, stockBodega)
      merged.stock = merged.stock_nevera + merged.stock_bodega
      return merged
    }
    return p
  })
  saveBarData(data)
}

// Transferir unidades de Bodega a Nevera (Reabastecer Nevera / Frío)
export function transferStockToNevera(productId: string, quantity: number): boolean {
  if (quantity <= 0) return false
  const data = loadBarData()
  let transferred = false
  const dateStr = formatRealDateTimeCO(new Date())
  const user = data.operatorName || 'Personal de Barra'

  data.products = (data.products || INITIAL_PRODUCTS).map((p) => {
    if (p.id === productId) {
      const currentNevera = p.stock_nevera ?? p.stock
      const currentBodega = p.stock_bodega ?? 0
      const qtyToMove = Math.min(quantity, currentBodega)

      if (qtyToMove <= 0) return p

      const newNevera = currentNevera + qtyToMove
      const newBodega = currentBodega - qtyToMove
      const totalStock = newNevera + newBodega
      transferred = true

      const invMov: InventoryMovementRecord = {
        id: 'inv-' + Date.now() + '-' + p.id,
        productId: p.id,
        productName: p.name,
        type: 'transfer',
        quantity: qtyToMove,
        reason: `Reabastecimiento de Nevera: ${qtyToMove} uds transferidas de Bodega a Nevera`,
        time: dateStr,
        user,
        resultingStock: totalStock,
        resultingNevera: newNevera,
        resultingBodega: newBodega,
      }
      data.inventoryMovements = [invMov, ...(data.inventoryMovements || [])]

      return {
        ...p,
        stock_nevera: newNevera,
        stock_bodega: newBodega,
        stock: totalStock,
      }
    }
    return p
  })

  if (transferred) {
    saveBarData(data)
  }
  return transferred
}

export function toggleProductActive(id: string): void {
  const data = loadBarData()
  data.products = (data.products || INITIAL_PRODUCTS).map((p) => {
    if (p.id === id) {
      const nextActive = p.active === false ? true : false
      return { ...p, active: nextActive }
    }
    return p
  })
  saveBarData(data)
}

export function deleteProductItem(id: string): void {
  const data = loadBarData()
  data.products = (data.products || INITIAL_PRODUCTS).filter((p) => p.id !== id)
  saveBarData(data)
}

export function adjustProductStock(
  id: string,
  delta: number,
  target: 'nevera' | 'bodega' = 'bodega',
  customReason?: string
): void {
  if (delta === 0) return
  const data = loadBarData()
  const dateStr = formatRealDateTimeCO(new Date())
  const user = data.operatorName || 'Personal de Barra'

  data.products = (data.products || INITIAL_PRODUCTS).map((p) => {
    if (p.id === id) {
      const currentNevera = p.stock_nevera ?? p.stock ?? 0
      const currentBodega = p.stock_bodega ?? 0

      let newNevera = currentNevera
      let newBodega = currentBodega

      if (target === 'nevera') {
        newNevera = Math.max(0, currentNevera + delta)
      } else {
        newBodega = Math.max(0, currentBodega + delta)
      }

      const newStock = newNevera + newBodega
      const actualDelta = newStock - (currentNevera + currentBodega)

      if (actualDelta !== 0) {
        const targetLabel = target === 'nevera' ? 'Nevera (Frías)' : 'Bodega (Reserva)'
        const invMov: InventoryMovementRecord = {
          id: 'inv-' + Date.now() + '-' + p.id,
          productId: p.id,
          productName: p.name,
          type: 'adjustment',
          quantity: actualDelta,
          reason:
            customReason ||
            `Ajuste rápido en ${targetLabel}: ${actualDelta > 0 ? '+' : ''}${actualDelta} uds`,
          time: dateStr,
          user,
          resultingStock: newStock,
          resultingNevera: newNevera,
          resultingBodega: newBodega,
        }
        data.inventoryMovements = [invMov, ...(data.inventoryMovements || [])]
      }

      return {
        ...p,
        stock_nevera: newNevera,
        stock_bodega: newBodega,
        stock: newStock,
      }
    }
    return p
  })
  saveBarData(data)
}

// Cierre de cuenta con archivado de recibo de venta (soporta descuentos y Happy Hours)
export function closeTableAndSaveReceipt(
  tableId: number,
  tip: number = 0,
  discountAmount: number = 0,
  discountName?: string
): SaleReceiptRecord | null {
  const data = loadBarData()
  const table = data.tables.find((t) => t.id === tableId)
  if (!table) return null

  const now = new Date()
  const timeStr = now.toLocaleDateString('es-CO') + ' ' + now.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })
  const subtotal = table.items.reduce((acc, it) => acc + it.subtotal, 0)
  const cleanDiscount = Math.min(subtotal, Math.max(0, discountAmount))
  const total = Math.max(0, subtotal - cleanDiscount) + tip

  const receipt: SaleReceiptRecord = {
    id: 'FAC-' + Date.now().toString().slice(-6),
    tableId: table.id,
    tableName: table.name,
    customerName: table.customerName,
    closedAt: timeStr,
    operator: data.operatorName || 'Cajero Principal',
    items: [...table.items],
    payments: [...(table.payments || [])],
    subtotal,
    discountAmount: cleanDiscount > 0 ? cleanDiscount : undefined,
    discountName: cleanDiscount > 0 ? discountName : undefined,
    tip,
    total,
  }

  data.closedSales = [receipt, ...(data.closedSales || [])]

  // Resetear la mesa
  data.tables = data.tables.map((t) => {
    if (t.id === tableId) {
      return {
        ...t,
        status: 'available' as const,
        items: [],
        payments: [],
        total: 0,
        paid: 0,
        pending: 0,
        openedAt: undefined,
        customerName: undefined,
        notes: undefined,
        appliedDiscountId: undefined,
      }
    }
    return t
  })

  saveBarData(data)
  return receipt
}

// === FUNCIONES DINÁMICAS DE GESTIÓN DE MESAS Y CUENTAS DE CLIENTES ===

export function addTable(params: {
  name: string
  capacity?: number
  customerName?: string
  notes?: string
  autoOpen?: boolean
}): TableState {
  const data = loadBarData()
  const nextId = (data.tables.length > 0 ? Math.max(...data.tables.map((t) => t.id)) : 0) + 1
  const timeNow = new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })

  const newTable: TableState = {
    id: nextId,
    name: params.name.trim() || `Mesa ${nextId}`,
    customerName: params.customerName?.trim() || undefined,
    capacity: params.capacity && params.capacity > 0 ? params.capacity : 4,
    status: params.autoOpen ? 'occupied' : 'available',
    openedAt: params.autoOpen ? timeNow : undefined,
    operator: data.operatorName || 'Cajero Principal',
    items: [],
    payments: [],
    total: 0,
    paid: 0,
    pending: 0,
    notes: params.notes?.trim() || undefined,
  }

  data.tables = [...data.tables, newTable]
  if (params.autoOpen || !data.activeTableId) {
    data.activeTableId = nextId
  }
  saveBarData(data)
  return newTable
}

export function updateTable(id: number, updates: Partial<TableState>): void {
  const data = loadBarData()
  data.tables = data.tables.map((t) => {
    if (t.id === id) {
      return { ...t, ...updates }
    }
    return t
  })
  saveBarData(data)
}

export function deleteTable(id: number): boolean {
  const data = loadBarData()
  const table = data.tables.find((t) => t.id === id)
  if (!table) return false

  data.tables = data.tables.filter((t) => t.id !== id)
  if (data.activeTableId === id) {
    data.activeTableId = data.tables[0]?.id || 1
  }
  saveBarData(data)
  return true
}

export function openTableWithCustomer(id: number, customerName?: string, notes?: string): void {
  const data = loadBarData()
  const timeNow = new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })

  data.tables = data.tables.map((t) => {
    if (t.id === id) {
      const wasAvailable = t.status === 'available'
      return {
        ...t,
        status: 'occupied' as const,
        openedAt: timeNow,
        customerName: customerName?.trim() || (wasAvailable ? undefined : t.customerName),
        notes: notes?.trim() || (wasAvailable ? undefined : t.notes),
        items: wasAvailable ? [] : (t.items || []),
        payments: wasAvailable ? [] : (t.payments || []),
        total: wasAvailable ? 0 : (t.total || 0),
        paid: wasAvailable ? 0 : (t.paid || 0),
        pending: wasAvailable ? 0 : (t.pending || 0),
      }
    }
    return t
  })
  data.activeTableId = id
  saveBarData(data)
}

// Actualizar configuración del establecimiento
export function updateBarSettings(newSettings: Partial<BarSettings>): void {
  const data = loadBarData()
  data.settings = { ...(data.settings || DEFAULT_SETTINGS), ...newSettings }
  saveBarData(data)
}

// Actualizar logotipo / foto del bar
export function updateBarLogo(logoUrl: string): void {
  const data = loadBarData()
  data.settings = {
    ...(data.settings || DEFAULT_SETTINGS),
    logoUrl,
  }
  saveBarData(data)
}

// Inicializar un nuevo bar registrado en el sistema 100% en CERO
export function registerNewBusinessBar(params: {
  barName: string
  ownerName: string
  phone?: string
  address?: string
  city?: string
  businessId?: string
}): void {
  const cleanName = params.barName.trim().toUpperCase()

  // 8 mesas disponibles y limpias en $0
  const cleanTables: TableState[] = Array.from({ length: 8 }, (_, idx) => ({
    id: idx + 1,
    name: `Mesa ${idx + 1}`,
    capacity: 4,
    status: 'available' as const,
    operator: params.ownerName,
    items: [],
    payments: [],
    total: 0,
    paid: 0,
    pending: 0,
  }))

  const cleanData: BarData = {
    operatorName: params.ownerName,
    activeTableId: 1,
    tables: cleanTables,
    cash: {
      initialCash: 0,
      cashSales: 0,
      electronicSales: 0,
      expenses: 0,
      expectedCash: 0,
      status: 'closed',
      openedAt: new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' }),
    },
    movements: [],
    products: [], // Catálogo en 0 para nuevo bar
    categories: [...DEFAULT_CATEGORIES],
    discounts: [...PRESET_DISCOUNTS],
    sessions: [],
    suppliers: [],
    purchases: [],
    inventoryMovements: [],
    closedSales: [],
    settings: {
      barName: cleanName,
      nit: 'Pendiente por registrar',
      address: params.address ? `${params.address}, ${params.city || ''}` : `${params.city || 'Colombia'}`,
      phone: params.phone || '+57 (300) 000-0000',
      footerText: `¡Gracias por tu visita a ${cleanName}! Vuelve pronto.`,
      tipPercentage: 10,
      taxPercentage: 8,
      businessType: 'Bar / Gastrobar',
      themePreset: 'rock-red',
      brandIcon: '🎸',
      slogan: `Control en tiempo real de mesas, pedidos, cobros e inventario de ${cleanName}.`,
    },
  }

  saveBarData(cleanData)

  if (params.businessId) {
    saveCloudBarData(params.businessId, cleanData).catch(() => {})
  }
}

// Cargar plantilla opcional de bebidas estándar colombianas
export function loadSuggestedProductsTemplate(): void {
  const data = loadBarData()
  data.products = INITIAL_PRODUCTS
  saveBarData(data)
}

// Reiniciar ÚNICAMENTE las mesas del salón (sin borrar productos, inventario, caja, configuración ni categorías)
export function resetTablesOnly(): void {
  const data = loadBarData()

  // Si había productos en comandas abiertas sin pagar, devolverlos a nevera para no perder inventario
  const returnMap = new Map<string, number>()
  for (const t of data.tables || []) {
    if (t.status === 'occupied' && (t.paid || 0) === 0) {
      for (const it of t.items || []) {
        returnMap.set(it.productId, (returnMap.get(it.productId) || 0) + it.quantity)
      }
    }
  }

  if (returnMap.size > 0 && Array.isArray(data.products)) {
    data.products = data.products.map((p) => {
      const qtyToReturn = returnMap.get(p.id)
      if (qtyToReturn) {
        const currentNevera = p.stock_nevera ?? p.stock
        const currentBodega = p.stock_bodega ?? 0
        const newNevera = currentNevera + qtyToReturn
        return {
          ...p,
          stock_nevera: newNevera,
          stock: newNevera + currentBodega,
        }
      }
      return p
    })
  }

  // Conservar las mesas configuradas por el bar (filtrando solo subcuentas temporales "- B") y liberarlas a $0
  const baseTables = (data.tables && data.tables.length > 0 ? data.tables : DEFAULT_BAR_DATA.tables).filter(
    (t) => !t.name.endsWith(' - B')
  )

  data.tables = (baseTables.length > 0 ? baseTables : DEFAULT_BAR_DATA.tables).map((t) => ({
    ...t,
    status: 'available' as const,
    items: [],
    payments: [],
    total: 0,
    paid: 0,
    pending: 0,
    openedAt: undefined,
    customerName: undefined,
    notes: undefined,
    appliedDiscountId: undefined,
  }))
  data.activeTableId = data.tables[0]?.id || 1
  saveBarData(data)
}

// Limpiar datos de operaciones de prueba para empezar el turno de hoy (conservando mesas, productos, categorías, descuentos y configuración)
export function clearOperationalDataOnly(): void {
  const data = loadBarData()
  const baseTables = (data.tables && data.tables.length > 0 ? data.tables : DEFAULT_BAR_DATA.tables).filter(
    (t) => !t.name.endsWith(' - B')
  )
  data.tables = (baseTables.length > 0 ? baseTables : DEFAULT_BAR_DATA.tables).map((t) => ({
    ...t,
    status: 'available' as const,
    items: [],
    payments: [],
    total: 0,
    paid: 0,
    pending: 0,
    openedAt: undefined,
    customerName: undefined,
    notes: undefined,
    appliedDiscountId: undefined,
  }))
  data.cash = {
    ...data.cash,
    cashSales: 0,
    electronicSales: 0,
    expenses: 0,
    expectedCash: data.cash.initialCash || 0,
  }
  data.movements = []
  data.closedSales = []
  saveBarData(data)
}

export function setActiveTableId(id: number): void {
  const data = loadBarData()
  data.activeTableId = id
  saveBarData(data)
}

// Evaluar si una promoción está activa en este instante (por día + hora, o si tiene forceActiveNow)
export function isPromotionActiveNow(promo: PromotionRule, now: Date = new Date()): boolean {
  if (!promo.active) return false
  if (promo.forceActiveNow) return true

  const currentDay = now.getDay() // 0 = Dom ... 6 = Sáb
  if (promo.daysOfWeek && promo.daysOfWeek.length > 0 && !promo.daysOfWeek.includes(currentDay)) {
    return false
  }

  const hh = String(now.getHours()).padStart(2, '0')
  const mm = String(now.getMinutes()).padStart(2, '0')
  const currentTime = `${hh}:${mm}`

  const start = promo.startTime || '00:00'
  const end = promo.endTime || '22:00'

  if (start <= end) {
    return currentTime >= start && currentTime <= end
  } else {
    // Rango que cruza medianoche
    return currentTime >= start || currentTime <= end
  }
}

// Calcular el precio final de un producto considerando promociones / descuentos automáticos activos
export function getEffectiveProductPrice(
  product: ProductState,
  promotions: PromotionRule[] = [],
  now: Date = new Date()
): { finalPrice: number; originalPrice: number; appliedPromo?: PromotionRule } {
  const originalPrice = product.price
  if (!promotions || promotions.length === 0) {
    return { finalPrice: originalPrice, originalPrice }
  }

  let bestPrice = originalPrice
  let bestPromo: PromotionRule | undefined

  for (const promo of promotions) {
    if (!isPromotionActiveNow(promo, now)) continue

    const matchesProduct = promo.productId
      ? promo.productId === product.id
      : promo.category === 'all' || product.category.toLowerCase() === promo.category.toLowerCase()

    if (!matchesProduct) continue

    let candidatePrice = originalPrice
    if (promo.discountType === 'percentage') {
      candidatePrice = Math.round(originalPrice * (1 - Math.min(100, Math.max(0, promo.discountValue)) / 100))
    } else if (promo.discountType === 'fixed_off') {
      candidatePrice = Math.max(0, originalPrice - promo.discountValue)
    } else if (promo.discountType === 'fixed_price') {
      candidatePrice = Math.max(0, promo.discountValue)
    }

    if (candidatePrice < bestPrice) {
      bestPrice = candidatePrice
      bestPromo = promo
    }
  }

  return {
    finalPrice: bestPrice,
    originalPrice,
    appliedPromo: bestPromo,
  }
}

export function addPromotionRule(rule: Omit<PromotionRule, 'id'>): PromotionRule {
  const data = loadBarData()
  const newRule: PromotionRule = {
    ...rule,
    id: 'promo-' + Date.now(),
  }
  data.promotions = [newRule, ...(data.promotions || [])]
  saveBarData(data)
  return newRule
}

export function updatePromotionRule(id: string, updates: Partial<PromotionRule>): void {
  const data = loadBarData()
  data.promotions = (data.promotions || []).map((p) =>
    p.id === id ? { ...p, ...updates, id: p.id } : p
  )
  saveBarData(data)
}

export function togglePromotionRule(id: string): void {
  const data = loadBarData()
  data.promotions = (data.promotions || []).map((p) =>
    p.id === id ? { ...p, active: !p.active } : p
  )
  saveBarData(data)
}

export function toggleForcePromotionNow(id: string): void {
  const data = loadBarData()
  data.promotions = (data.promotions || []).map((p) =>
    p.id === id ? { ...p, active: true, forceActiveNow: !p.forceActiveNow } : p
  )
  saveBarData(data)
}

export function deletePromotionRule(id: string): void {
  const data = loadBarData()
  data.promotions = (data.promotions || []).filter((p) => p.id !== id)
  saveBarData(data)
}

// Aplicar un descuento manual directo a los productos/unidades de una mesa (permite descontar todas las unidades o solo N unidades de una fila)
export function applyManualDiscountToTable(
  tableId: number,
  discountType: 'percentage' | 'fixed_off' | 'fixed_price',
  discountValue: number,
  targetProductId?: string,
  unitsToDiscount?: number,
  customLabel?: string
): void {
  if (discountValue <= 0) return
  const data = loadBarData()

  data.tables = data.tables.map((t) => {
    if (t.id !== tableId) return t

    const rawUpdated: OrderItemState[] = []

    for (const it of t.items || []) {
      const itemKey = `${it.productId}__${it.unitPrice}`
      const matchesTarget =
        !targetProductId ||
        it.productId === targetProductId ||
        itemKey === targetProductId ||
        (targetProductId.startsWith('cat:') &&
          ((data.products || []).find((p) => p.id === it.productId)?.category.toLowerCase() ===
            targetProductId.slice(4).toLowerCase()))

      if (!matchesTarget) {
        rawUpdated.push(it)
        continue
      }

      // Buscar el precio base original del catálogo para calcular el descuento
      const catalogProduct = (data.products || []).find((p) => p.id === it.productId)
      const basePrice = catalogProduct ? catalogProduct.price : it.unitPrice

      let newUnitPrice = basePrice
      if (discountType === 'percentage') {
        newUnitPrice = Math.round(basePrice * (1 - Math.min(100, discountValue) / 100))
      } else if (discountType === 'fixed_price') {
        newUnitPrice = Math.max(0, discountValue)
      } else {
        newUnitPrice = Math.max(0, basePrice - discountValue)
      }

      const baseName = catalogProduct
        ? catalogProduct.name
        : it.name.replace(/\s*\(Desc\.[^)]*\)|\s*\(Promo\)/g, '')
      const tagLabel = customLabel ? `(${customLabel})` : '(Desc.)'
      const discountedName = newUnitPrice < basePrice ? `${baseName} ${tagLabel}` : baseName

      const qtyToApply =
        unitsToDiscount && unitsToDiscount > 0 && unitsToDiscount < it.quantity
          ? Math.floor(unitsToDiscount)
          : it.quantity
      const remainingQty = it.quantity - qtyToApply

      // Unidades con el descuento aplicado
      rawUpdated.push({
        ...it,
        name: discountedName,
        quantity: qtyToApply,
        unitPrice: newUnitPrice,
        subtotal: newUnitPrice * qtyToApply,
      })

      // Si solo se aplicó a algunas unidades de la fila, conservar el resto a su precio anterior
      if (remainingQty > 0) {
        rawUpdated.push({
          ...it,
          quantity: remainingQty,
          subtotal: it.unitPrice * remainingQty,
        })
      }
    }

    // Consolidar si dos filas quedaron al mismo precio tras el descuento
    const mergedMap = new Map<string, OrderItemState>()
    for (const it of rawUpdated) {
      const key = `${it.productId}__${it.unitPrice}`
      const existing = mergedMap.get(key)
      if (existing) {
        const newQty = existing.quantity + it.quantity
        mergedMap.set(key, {
          ...existing,
          quantity: newQty,
          subtotal: newQty * existing.unitPrice,
        })
      } else {
        mergedMap.set(key, it)
      }
    }
    const updatedItems = Array.from(mergedMap.values())

    const totalAmount = updatedItems.reduce((acc, it) => acc + it.subtotal, 0)
    const paid = t.paid || 0
    const pending = Math.max(0, totalAmount - paid)

    return {
      ...t,
      items: updatedItems,
      total: totalAmount,
      paid,
      pending,
    }
  })

  saveBarData(data)
}

// Agregar producto a una mesa (si ya había unidades con descuento a otro precio, agrega una fila nueva al precio actual)
export function addItemToTable(tableId: number, product: ProductState, quantity: number = 1): void {
  const data = loadBarData()
  const timeNow = new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })
  const { finalPrice, appliedPromo } = getEffectiveProductPrice(product, data.promotions || [])

  data.tables = data.tables.map((t) => {
    if (t.id === tableId) {
      const currentItems = [...(t.items || [])]
      // Busca únicamente una fila que tenga el MISMO producto Y el MISMO precio unitario actual
      const existingIdx = currentItems.findIndex(
        (it) => it.productId === product.id && it.unitPrice === finalPrice
      )

      if (existingIdx >= 0) {
        const item = currentItems[existingIdx]
        const newQty = item.quantity + quantity
        currentItems[existingIdx] = {
          ...item,
          quantity: newQty,
          subtotal: newQty * item.unitPrice,
        }
      } else {
        currentItems.push({
          productId: product.id,
          name: appliedPromo ? `${product.name} (Promo)` : product.name,
          quantity,
          unitPrice: finalPrice,
          subtotal: quantity * finalPrice,
        })
      }

      const totalAmount = currentItems.reduce((acc, it) => acc + it.subtotal, 0)
      const paid = t.paid || 0
      const pending = Math.max(0, totalAmount - paid)

      return {
        ...t,
        status: 'occupied',
        openedAt: t.openedAt || timeNow,
        items: currentItems,
        total: totalAmount,
        paid,
        pending,
      }
    }
    return t
  })

  // Ajustar existencias (prioridad: nevera / frío primero, luego bodega)
  data.products = (data.products || INITIAL_PRODUCTS).map((p) => {
    if (p.id === product.id) {
      const currentNevera = p.stock_nevera ?? p.stock
      const currentBodega = p.stock_bodega ?? 0
      const deductFromNevera = Math.min(quantity, currentNevera)
      const remaining = quantity - deductFromNevera
      const deductFromBodega = Math.min(remaining, currentBodega)

      const newNevera = Math.max(0, currentNevera - deductFromNevera)
      const newBodega = Math.max(0, currentBodega - deductFromBodega)
      const newStock = newNevera + newBodega

      return {
        ...p,
        stock_nevera: newNevera,
        stock_bodega: newBodega,
        stock: newStock,
      }
    }
    return p
  })

  data.activeTableId = tableId
  saveBarData(data)
}

// Cambiar cantidad de un producto en la mesa (identificando también su precio unitario para no afectar otra fila del mismo producto)
export function updateTableItemQty(
  tableId: number,
  productId: string,
  delta: number,
  unitPrice?: number
): void {
  const data = loadBarData()

  data.tables = data.tables.map((t) => {
    if (t.id === tableId) {
      const updatedItems: OrderItemState[] = []
      for (const it of t.items || []) {
        const matches =
          it.productId === productId && (unitPrice === undefined || it.unitPrice === unitPrice)
        if (matches) {
          const newQty = it.quantity + delta
          if (newQty > 0) {
            updatedItems.push({
              ...it,
              quantity: newQty,
              subtotal: newQty * it.unitPrice,
            })
          }
        } else {
          updatedItems.push(it)
        }
      }

      const totalAmount = updatedItems.reduce((acc, it) => acc + it.subtotal, 0)
      const paid = t.paid || 0
      const pending = Math.max(0, totalAmount - paid)
      const isOccupied = updatedItems.length > 0 || paid > 0

      return {
        ...t,
        status: isOccupied ? 'occupied' : 'available',
        openedAt: isOccupied ? t.openedAt : undefined,
        items: updatedItems,
        total: totalAmount,
        paid,
        pending,
      }
    }
    return t
  })

  // Ajustar stock (prioridad de salida o devolución en nevera)
  data.products = (data.products || INITIAL_PRODUCTS).map((p) => {
    if (p.id === productId) {
      const currentNevera = p.stock_nevera ?? p.stock
      const currentBodega = p.stock_bodega ?? 0

      if (delta > 0) {
        // Se añadieron más unidades: descontar de nevera primero
        const deductFromNevera = Math.min(delta, currentNevera)
        const remaining = delta - deductFromNevera
        const deductFromBodega = Math.min(remaining, currentBodega)
        const newNevera = Math.max(0, currentNevera - deductFromNevera)
        const newBodega = Math.max(0, currentBodega - deductFromBodega)
        return {
          ...p,
          stock_nevera: newNevera,
          stock_bodega: newBodega,
          stock: newNevera + newBodega,
        }
      } else {
        // Se restaron unidades: devolver a la nevera
        const qtyToReturn = Math.abs(delta)
        const newNevera = currentNevera + qtyToReturn
        return {
          ...p,
          stock_nevera: newNevera,
          stock: newNevera + currentBodega,
        }
      }
    }
    return p
  })

  data.activeTableId = tableId
  saveBarData(data)
}

// Eliminar una fila específica de producto de la mesa (diferenciando por unitPrice si hay con descuento y sin descuento)
export function removeTableItem(
  tableId: number,
  productId: string,
  unitPrice?: number
): void {
  const data = loadBarData()
  let qtyToReturn = 0

  data.tables = data.tables.map((t) => {
    if (t.id === tableId) {
      const matches = (it: OrderItemState) =>
        it.productId === productId && (unitPrice === undefined || it.unitPrice === unitPrice)
      const found = (t.items || []).find(matches)
      if (found) qtyToReturn = found.quantity

      const filtered = (t.items || []).filter((it) => !matches(it))
      const totalAmount = filtered.reduce((acc, it) => acc + it.subtotal, 0)
      const paid = t.paid || 0
      const pending = Math.max(0, totalAmount - paid)
      const isOccupied = filtered.length > 0 || paid > 0

      return {
        ...t,
        status: isOccupied ? 'occupied' : 'available',
        openedAt: isOccupied ? t.openedAt : undefined,
        items: filtered,
        total: totalAmount,
        paid,
        pending,
      }
    }
    return t
  })

  if (qtyToReturn > 0) {
    data.products = (data.products || INITIAL_PRODUCTS).map((p) => {
      if (p.id === productId) {
        const currentNevera = p.stock_nevera ?? p.stock
        const currentBodega = p.stock_bodega ?? 0
        const newNevera = currentNevera + qtyToReturn
        return {
          ...p,
          stock_nevera: newNevera,
          stock: newNevera + currentBodega,
        }
      }
      return p
    })
  }

  data.activeTableId = tableId
  saveBarData(data)
}

// Vaciar comanda completa de una mesa
export function clearTableOrder(tableId: number): void {
  const data = loadBarData()
  const table = data.tables.find((t) => t.id === tableId)
  const items = table?.items || []

  // Devolver todo el stock
  const returnMap = new Map<string, number>()
  for (const it of items) {
    returnMap.set(it.productId, (returnMap.get(it.productId) || 0) + it.quantity)
  }

  data.products = (data.products || INITIAL_PRODUCTS).map((p) => {
    const qty = returnMap.get(p.id)
    if (qty) {
      const currentNevera = p.stock_nevera ?? p.stock
      const currentBodega = p.stock_bodega ?? 0
      const newNevera = currentNevera + qty
      return {
        ...p,
        stock_nevera: newNevera,
        stock: newNevera + currentBodega,
      }
    }
    return p
  })

  data.tables = data.tables.map((t) => {
    if (t.id === tableId) {
      return {
        ...t,
        status: 'available',
        openedAt: undefined,
        items: [],
        payments: [],
        total: 0,
        paid: 0,
        pending: 0,
      }
    }
    return t
  })

  data.activeTableId = tableId
  saveBarData(data)
}

// Apertura de turno de caja (guardando fecha y hora completa real DD/MM/YYYY hh:mm)
export function openCashShift(initialBase: number, operatorName?: string): CashSessionRecord {
  const data = loadBarData()
  const nowTs = Date.now()
  const fullDateTime = formatRealDateTimeCO(nowTs)
  const sessionId = 'ses-' + nowTs
  const operator = operatorName || data.operatorName || 'Cajero Principal'

  data.cash = {
    initialCash: initialBase,
    cashSales: 0,
    electronicSales: 0,
    expenses: 0,
    expectedCash: initialBase,
    status: 'open',
    openedAt: fullDateTime,
    currentSessionId: sessionId,
  }

  const openMovement: CashMovementRecord = {
    id: 'mov-' + nowTs,
    type: 'in',
    category: 'Base Inicial',
    description: `Apertura de turno (Base: $ ${initialBase.toLocaleString('es-CO')})`,
    amount: initialBase,
    time: fullDateTime,
    user: operator,
    sessionId,
  }

  data.movements = [openMovement, ...(data.movements || [])]

  const newSession: CashSessionRecord = {
    id: sessionId,
    openedAt: fullDateTime,
    operator,
    initialCash: initialBase,
    cashSales: 0,
    electronicSales: 0,
    expenses: 0,
    expectedCash: initialBase,
    status: 'open',
  }

  saveBarData(data)
  return newSession
}

// Cierre de turno de caja y arqueo (conservando la fecha real de apertura y guardando la fecha real de cierre)
export function closeCashShift(actualCash: number, notes?: string): CashSessionRecord {
  const data = loadBarData()
  const nowTs = Date.now()
  const fullCloseDateTime = formatRealDateTimeCO(nowTs)
  const expected = data.cash.expectedCash
  const difference = actualCash - expected
  const sessionId = data.cash.currentSessionId || ('ses-' + nowTs)
  const openTs = extractTimestampFromId(sessionId)
  const realOpenedAt =
    data.cash.openedAt && data.cash.openedAt.includes('/') && !data.cash.openedAt.startsWith('Hoy')
      ? data.cash.openedAt
      : openTs > 0
      ? formatRealDateTimeCO(openTs)
      : fullCloseDateTime

  const closedSession: CashSessionRecord = {
    id: sessionId,
    openedAt: realOpenedAt,
    closedAt: fullCloseDateTime,
    operator: data.operatorName || 'Cajero Principal',
    initialCash: data.cash.initialCash,
    cashSales: data.cash.cashSales,
    electronicSales: data.cash.electronicSales,
    expenses: data.cash.expenses,
    expectedCash: expected,
    actualCash,
    difference,
    notes: notes || (difference === 0 ? 'Cuadre exacto sin novedades.' : difference > 0 ? `Sobrante de $ ${difference.toLocaleString('es-CO')}` : `Faltante de $ ${Math.abs(difference).toLocaleString('es-CO')}`),
    status: 'closed',
  }

  data.sessions = [closedSession, ...(data.sessions || [])]
  data.cash.status = 'closed'

  const closeMovement: CashMovementRecord = {
    id: 'mov-' + nowTs,
    type: 'out',
    category: 'Arqueo de Cierre',
    description: `Cierre de turno: Contado $ ${actualCash.toLocaleString('es-CO')} (${difference === 0 ? 'Cuadre exacto' : difference > 0 ? 'Sobrante' : 'Faltante'})`,
    amount: 0,
    time: fullCloseDateTime,
    user: data.operatorName,
    sessionId,
  }

  data.movements = [closeMovement, ...(data.movements || [])]

  saveBarData(data)
  return closedSession
}

// Registro de gastos o ingresos menores de caja (con fecha real y vinculado al turno activo)
export function addCashMovement(type: 'in' | 'out', category: string, amount: number, description: string): void {
  const data = loadBarData()
  const nowTs = Date.now()
  const fullDateTime = formatRealDateTimeCO(nowTs)

  if (type === 'out') {
    data.cash.expenses += amount
    data.cash.expectedCash = Math.max(0, data.cash.expectedCash - amount)
  } else {
    data.cash.expectedCash += amount
  }

  const movement: CashMovementRecord = {
    id: 'mov-' + nowTs,
    type,
    category,
    description,
    amount: type === 'out' ? -amount : amount,
    time: fullDateTime,
    user: data.operatorName,
    sessionId: data.cash.currentSessionId,
  }

  data.movements = [movement, ...(data.movements || [])]
  saveBarData(data)
}

// === FUNCIONES ETAPA 7: PROVEEDORES, COMPRAS E INVENTARIO ===

// Agregar un nuevo proveedor
export function addSupplier(supplier: Omit<SupplierState, 'id'>): SupplierState {
  const data = loadBarData()
  const newSupplier: SupplierState = {
    ...supplier,
    id: 'sup-' + Date.now(),
  }
  data.suppliers = [newSupplier, ...(data.suppliers || INITIAL_SUPPLIERS)]
  saveBarData(data)
  return newSupplier
}

// Actualizar un proveedor existente
export function updateSupplier(id: string, updates: Partial<SupplierState>): void {
  const data = loadBarData()
  data.suppliers = (data.suppliers || INITIAL_SUPPLIERS).map((s) => {
    if (s.id === id) {
      return { ...s, ...updates }
    }
    return s
  })
  saveBarData(data)
}

// Eliminar un proveedor
export function deleteSupplier(id: string): void {
  const data = loadBarData()
  data.suppliers = (data.suppliers || INITIAL_SUPPLIERS).filter((s) => s.id !== id)
  saveBarData(data)
}

// Registrar una compra de reabastecimiento a proveedor
export function registerPurchase(purchaseData: Omit<PurchaseRecord, 'id' | 'date' | 'user'>): PurchaseRecord {
  const data = loadBarData()
  const dateStr = formatRealDateTimeCO(new Date())
  const user = data.operatorName || 'Cajero Principal'
  const purchaseId = 'OC-' + (100 + (data.purchases?.length || 0) + 1)

  const newPurchase: PurchaseRecord = {
    ...purchaseData,
    id: purchaseId,
    date: dateStr,
    user,
  }

  // Actualizar existencias y costo unitario de cada producto comprado (ingresan a Bodega)
  data.products = (data.products || INITIAL_PRODUCTS).map((p) => {
    const purchasedItem = purchaseData.items.find((it) => it.productId === p.id)
    if (purchasedItem) {
      const currentNevera = p.stock_nevera ?? 0
      const currentBodega = p.stock_bodega ?? p.stock
      const newBodega = currentBodega + purchasedItem.quantity
      const newStock = currentNevera + newBodega
      const newCost = purchasedItem.unitCost > 0 ? purchasedItem.unitCost : p.cost

      // Registrar movimiento en el kardex
      const invMov: InventoryMovementRecord = {
        id: 'inv-' + Date.now() + '-' + p.id,
        productId: p.id,
        productName: p.name,
        type: 'purchase',
        quantity: purchasedItem.quantity,
        reason: `Compra ${purchaseId} a ${purchaseData.supplierName}${purchaseData.invoiceNumber ? ` (Fact: ${purchaseData.invoiceNumber})` : ''}`,
        time: dateStr,
        user,
        resultingStock: newStock,
        resultingNevera: currentNevera,
        resultingBodega: newBodega,
      }
      data.inventoryMovements = [invMov, ...(data.inventoryMovements || [])]

      return {
        ...p,
        stock_bodega: newBodega,
        stock_nevera: currentNevera,
        stock: newStock,
        cost: newCost,
      }
    }
    return p
  })

  // Si se pagó con Efectivo de Caja, registrar el egreso en caja
  if (purchaseData.paymentMethod === 'Efectivo Caja' && purchaseData.totalAmount > 0) {
    data.cash.expenses += purchaseData.totalAmount
    data.cash.expectedCash = Math.max(0, data.cash.expectedCash - purchaseData.totalAmount)
    data.movements.unshift({
      id: 'mov-' + Date.now(),
      type: 'out',
      category: 'Pago Proveedor',
      description: `Compra ${purchaseId} a ${purchaseData.supplierName}`,
      amount: -purchaseData.totalAmount,
      time: dateStr,
      user,
      sessionId: data.cash.currentSessionId,
    })
  }

  data.purchases = [newPurchase, ...(data.purchases || [])]
  saveBarData(data)
  return newPurchase
}

// Registrar ajuste manual de inventario (merma, rotura o conteo físico)
export function registerInventoryAdjustment(
  productId: string,
  type: 'loss' | 'adjustment',
  quantity: number,
  reason: string,
  target: 'nevera' | 'bodega' = 'nevera'
): void {
  const data = loadBarData()
  const timeNow = new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })
  const dateStr = `Hoy, ${timeNow}`
  const user = data.operatorName || 'Cajero Principal'

  data.products = (data.products || INITIAL_PRODUCTS).map((p) => {
    if (p.id === productId) {
      const currentNevera = p.stock_nevera ?? p.stock ?? 0
      const currentBodega = p.stock_bodega ?? 0

      let newNevera = currentNevera
      let newBodega = currentBodega

      if (target === 'nevera') {
        newNevera = Math.max(0, currentNevera + quantity)
      } else {
        newBodega = Math.max(0, currentBodega + quantity)
      }

      const newStock = newNevera + newBodega

      const invMov: InventoryMovementRecord = {
        id: 'inv-' + Date.now(),
        productId: p.id,
        productName: p.name,
        type,
        quantity,
        reason: `${reason} (${target === 'nevera' ? 'Nevera' : 'Bodega'})`,
        time: dateStr,
        user,
        resultingStock: newStock,
        resultingNevera: newNevera,
        resultingBodega: newBodega,
      }
      data.inventoryMovements = [invMov, ...(data.inventoryMovements || [])]

      return {
        ...p,
        stock_nevera: newNevera,
        stock_bodega: newBodega,
        stock: newStock,
      }
    }
    return p
  })

  saveBarData(data)
}

// === GESTIÓN DE CATEGORÍAS PERSONALIZADAS POR NEGOCIO ===

export function addCategory(name: string, icon: string = '🍸'): CategoryState {
  const data = loadBarData()
  const cleanName = name.trim()
  const currentCategories = data.categories || [...DEFAULT_CATEGORIES]

  const existing = currentCategories.find((c) => c.name.toLowerCase() === cleanName.toLowerCase())
  if (existing) return existing

  const newCat: CategoryState = {
    id: cleanName,
    name: cleanName,
    icon: icon.trim() || '🍸',
    isDefault: false,
  }
  data.categories = [...currentCategories, newCat]
  saveBarData(data)
  return newCat
}

export function deleteCategory(id: string): boolean {
  const data = loadBarData()
  const currentCategories = data.categories || [...DEFAULT_CATEGORIES]
  const target = currentCategories.find((c) => c.id === id)
  if (!target || target.isDefault) return false

  data.categories = currentCategories.filter((c) => c.id !== id)
  saveBarData(data)
  return true
}

// === GESTIÓN DE DESCUENTOS Y HAPPY HOURS POR LOCAL ===

export function addCustomDiscount(
  params: Omit<DiscountRuleState, 'id' | 'isPreset'>
): DiscountRuleState {
  const data = loadBarData()
  const currentDiscounts = data.discounts && data.discounts.length > 0 ? data.discounts : [...PRESET_DISCOUNTS]

  const newDiscount: DiscountRuleState = {
    ...params,
    id: 'disc-' + Date.now(),
    isPreset: false,
    active: params.active !== undefined ? params.active : true,
  }

  data.discounts = [...currentDiscounts, newDiscount]
  saveBarData(data)
  return newDiscount
}

export function updateDiscountRule(
  id: string,
  updates: Partial<Omit<DiscountRuleState, 'id'>>
): void {
  const data = loadBarData()
  const currentDiscounts = data.discounts && data.discounts.length > 0 ? data.discounts : [...PRESET_DISCOUNTS]
  data.discounts = currentDiscounts.map((d) => {
    if (d.id === id) {
      return {
        ...d,
        ...updates,
        id: d.id,
      }
    }
    return d
  })
  saveBarData(data)
}

export function toggleDiscountActive(id: string): void {
  const data = loadBarData()
  data.discounts = (data.discounts && data.discounts.length > 0 ? data.discounts : [...PRESET_DISCOUNTS]).map((d) => {
    if (d.id === id) {
      return { ...d, active: !d.active }
    }
    return d
  })
  saveBarData(data)
}

export function deleteCustomDiscount(id: string): boolean {
  const data = loadBarData()
  const currentDiscounts = data.discounts && data.discounts.length > 0 ? data.discounts : [...PRESET_DISCOUNTS]
  const target = currentDiscounts.find((d) => d.id === id)
  // Los descuentos predeterminados no se eliminan, siempre se mantienen en el sistema
  if (!target || target.isPreset) return false

  data.discounts = currentDiscounts.filter((d) => d.id !== id)
  saveBarData(data)
  return true
}

// Aplicar una regla de Descuento / Happy Hour del local directamente al precio unitario de las unidades en la comanda
export function applyDiscountRuleToTableUnits(
  tableId: number,
  discount: DiscountRuleState,
  targetProductId?: string,
  unitsToDiscount?: number
): void {
  const unitMode: 'percentage' | 'fixed_off' | 'fixed_price' =
    discount.type === 'percentage'
      ? 'percentage'
      : discount.type === 'fixed_price'
      ? 'fixed_price'
      : 'fixed_off'

  const effectiveTarget =
    targetProductId ||
    (discount.scope === 'product' && discount.productId
      ? discount.productId
      : discount.scope === 'category' && discount.categoryName
      ? `cat:${discount.categoryName}`
      : undefined)

  applyManualDiscountToTable(
    tableId,
    unitMode,
    discount.value,
    effectiveTarget,
    unitsToDiscount,
    discount.isHappyHour ? 'Happy Hour' : 'Desc.'
  )
}

// Calcular el monto en COP de un descuento / Happy Hour sobre los ítems de una mesa
export function calculateDiscountForOrder(
  items: OrderItemState[],
  products: ProductState[],
  discount?: DiscountRuleState | null
): number {
  if (!discount || !discount.active || !items || items.length === 0) return 0

  const subtotalAll = items.reduce((acc, it) => acc + it.subtotal, 0)
  if (subtotalAll <= 0) return 0

  // Filtrar los ítems elegibles según el alcance (toda la cuenta, categoría o producto específico)
  const eligibleItems = items.filter((it) => {
    if (discount.scope === 'product' && discount.productId) {
      return it.productId === discount.productId
    }
    if (discount.scope === 'category' && discount.categoryName) {
      const targetCat = discount.categoryName.toLowerCase()
      const prod = products.find((p) => p.id === it.productId)
      return (
        (prod && prod.category.toLowerCase().includes(targetCat)) ||
        it.name.toLowerCase().includes(targetCat)
      )
    }
    return true
  })

  if (eligibleItems.length === 0) return 0

  const eligibleAmount = eligibleItems.reduce((acc, it) => acc + it.subtotal, 0)
  if (eligibleAmount <= 0) return 0

  if (discount.type === 'percentage') {
    const pct = Math.min(100, Math.max(0, discount.value))
    return Math.round((eligibleAmount * pct) / 100)
  } else if (discount.type === 'fixed_off') {
    // Descuento por cada unidad elegible ($ menos c/u)
    const perUnitOff = Math.max(0, discount.value)
    const totalUnitDiscount = eligibleItems.reduce(
      (acc, it) => acc + Math.min(it.unitPrice, perUnitOff) * it.quantity,
      0
    )
    return Math.min(eligibleAmount, totalUnitDiscount)
  } else if (discount.type === 'fixed_price') {
    // Dejar cada unidad elegible a un precio fijo ($ c/u)
    const targetUnitPrice = Math.max(0, discount.value)
    const totalPriceDiff = eligibleItems.reduce(
      (acc, it) => acc + Math.max(0, it.unitPrice - targetUnitPrice) * it.quantity,
      0
    )
    return Math.min(eligibleAmount, totalPriceDiff)
  } else {
    // Valor fijo al total ('fixed')
    return Math.min(eligibleAmount, Math.max(0, discount.value))
  }
}

export function resetBarData(): BarData {
  resetTablesOnly()
  return loadBarData()
}

function subscribe(callback: () => void) {
  listeners.add(callback)
  const handler = () => callback()
  if (typeof window !== 'undefined') {
    window.addEventListener('rock_bar_state_updated', handler)
    window.addEventListener('storage', handler)
  }
  return () => {
    listeners.delete(callback)
    if (typeof window !== 'undefined') {
      window.removeEventListener('rock_bar_state_updated', handler)
      window.removeEventListener('storage', handler)
    }
  }
}

export function useBarStore(): BarData {
  return useSyncExternalStore(subscribe, loadBarData, () => DEFAULT_BAR_DATA)
}
