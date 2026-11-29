'use client'

import { useState } from 'react'
import {
  ReceiptText,
  CreditCard,
  DollarSign,
  Smartphone,
  Landmark,
  CheckCircle,
  AlertCircle,
  Printer,
  Check,
  X,
  FileText,
  History,
} from 'lucide-react'
import Link from 'next/link'
import {
  useBarStore,
  loadBarData,
  saveBarData,
  closeTableAndSaveReceipt,
  updateTable,
  PRESET_DISCOUNTS,
  calculateDiscountForOrder,
  TableState,
  PaymentRecord,
  SaleReceiptRecord,
} from '@/lib/barState'

export default function CobroPage() {
  const barData = useBarStore()
  const tables = barData.tables
  const closedSales = barData.closedSales || []
  const settings = barData.settings || {
    barName: 'ROCK BAR',
    nit: '900.123.456-7',
    address: 'Calle 10 # 40-20',
    phone: '+57 (4) 444-1234',
    footerText: '¡Gracias por tu visita a Rock Bar! El rock nunca muere.',
  }

  const [selectedTableId, setSelectedTableId] = useState<number>(3)
  const [paymentMethod, setPaymentMethod] = useState<string>('Efectivo')
  const [customAmount, setCustomAmount] = useState<number | null>(null)
  const [cashReceived, setCashReceived] = useState<number>(50000)
  const [notification, setNotification] = useState<string>('')

  // Estado para visualización / impresión de Ticket Térmico
  const [showTicketModal, setShowTicketModal] = useState<boolean>(false)
  const [activeReceipt, setActiveReceipt] = useState<SaleReceiptRecord | null>(null)
  const [isPreBill, setIsPreBill] = useState<boolean>(false)
  const [addTip, setAddTip] = useState<boolean>(false)
  const [tipPercent, setTipPercent] = useState<number>(10)

  const currentAccount = tables.find((t: TableState) => t.id === selectedTableId) || tables[0]

  const formatCOP = (val: number) => '$ ' + val.toLocaleString('es-CO')

  const availableDiscounts = (barData.discounts && barData.discounts.length > 0 ? barData.discounts : PRESET_DISCOUNTS).filter(
    (d) => d.active
  )
  const selectedDiscount = availableDiscounts.find((d) => d.id === currentAccount?.appliedDiscountId) || null
  const discountAmount = calculateDiscountForOrder(
    currentAccount?.items || [],
    barData.products || [],
    selectedDiscount
  )
  const netTotalWithDiscount = Math.max(0, (currentAccount?.total || 0) - discountAmount)
  const netPendingAfterDiscount = Math.max(0, netTotalWithDiscount - (currentAccount?.paid || 0))

  const effectiveAmount = customAmount !== null ? customAmount : netPendingAfterDiscount

  const handleToggleAccountDiscount = (discountId: string) => {
    if (!currentAccount) return
    const nextId = currentAccount.appliedDiscountId === discountId ? undefined : discountId
    updateTable(currentAccount.id, {
      appliedDiscountId: nextId,
    })
    setCustomAmount(null)
  }

  // Ver e imprimir pre-cuenta antes de cobrar
  const handleViewPreBill = () => {
    if (!currentAccount || !currentAccount.items || currentAccount.items.length === 0) {
      setNotification('Esta mesa no tiene productos en la comanda para generar pre-cuenta.')
      setTimeout(() => setNotification(''), 3500)
      return
    }

    const now = new Date()
    const timeStr = now.toLocaleDateString('es-CO') + ' ' + now.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })
    const subtotal = currentAccount.items.reduce((acc, it) => acc + it.subtotal, 0)
    const afterDiscount = Math.max(0, subtotal - discountAmount)
    const tipAmount = addTip ? Math.round(afterDiscount * (tipPercent / 100)) : 0

    const preReceipt: SaleReceiptRecord = {
      id: 'PRE-CUENTA',
      tableId: currentAccount.id,
      tableName: currentAccount.name,
      closedAt: timeStr,
      operator: barData.operatorName || 'Cajero Principal',
      items: currentAccount.items,
      payments: currentAccount.payments || [],
      subtotal,
      discountAmount: discountAmount > 0 ? discountAmount : undefined,
      discountName: discountAmount > 0 && selectedDiscount ? selectedDiscount.name : undefined,
      tip: tipAmount,
      total: afterDiscount + tipAmount,
    }

    setActiveReceipt(preReceipt)
    setIsPreBill(true)
    setShowTicketModal(true)
  }

  // Registrar pago o abono (guardando fecha y hora real y vinculando al turno de caja actual)
  const handleRegisterPayment = () => {
    if (!currentAccount || effectiveAmount <= 0) return

    const data = loadBarData()
    const now = new Date()
    const nowTs = now.getTime()
    const datePart = now.toLocaleDateString('es-CO', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    })
    const timePart = now.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })
    const fullTimeStr = `${datePart} ${timePart}`

    const paymentRecord: PaymentRecord = {
      id: 'pay-' + nowTs,
      method: paymentMethod,
      amount: effectiveAmount,
      timestamp: fullTimeStr,
      operator: data.operatorName,
    }

    // Actualizar mesa
    let newPending = 0
    const updatedTables = data.tables.map((t) => {
      if (t.id === selectedTableId) {
        const newPaid = (t.paid || 0) + effectiveAmount
        newPending = Math.max(0, (t.total || 0) - newPaid)
        return {
          ...t,
          paid: newPaid,
          pending: newPending,
          payments: [...(t.payments || []), paymentRecord],
        }
      }
      return t
    })

    // Actualizar caja según método de pago
    if (paymentMethod === 'Efectivo') {
      data.cash.cashSales += effectiveAmount
      data.cash.expectedCash += effectiveAmount
      data.movements.unshift({
        id: 'mov-' + nowTs,
        type: 'sale',
        category: 'Venta',
        description: `Pago en efectivo ${currentAccount.name}`,
        amount: effectiveAmount,
        time: fullTimeStr,
        user: data.operatorName,
        sessionId: data.cash.currentSessionId,
      })
    } else {
      data.cash.electronicSales += effectiveAmount
      data.movements.unshift({
        id: 'mov-' + nowTs,
        type: 'sale',
        category: 'Venta Electrónica',
        description: `Pago ${paymentMethod} ${currentAccount.name}`,
        amount: effectiveAmount,
        time: fullTimeStr,
        user: data.operatorName,
        sessionId: data.cash.currentSessionId,
      })
    }

    data.tables = updatedTables
    saveBarData(data)
    setCustomAmount(null)
    setNotification(`¡Pago de ${formatCOP(effectiveAmount)} con ${paymentMethod} registrado para ${currentAccount.name}!`)
    setTimeout(() => setNotification(''), 4500)
  }

  // Cerrar cuenta y liberar mesa (cuando saldo = $0) y generar factura definitiva
  const handleCloseAndFreeTable = () => {
    if (!currentAccount || netPendingAfterDiscount > 0) return

    const subtotal = currentAccount.items?.reduce((acc, it) => acc + it.subtotal, 0) || 0
    const afterDiscount = Math.max(0, subtotal - discountAmount)
    const tipAmount = addTip ? Math.round(afterDiscount * (tipPercent / 100)) : 0

    const savedReceipt = closeTableAndSaveReceipt(
      selectedTableId,
      tipAmount,
      discountAmount,
      selectedDiscount?.name
    )
    if (savedReceipt) {
      setActiveReceipt(savedReceipt)
      setIsPreBill(false)
      setShowTicketModal(true)
      setCustomAmount(null)
      setNotification(`¡Cuenta de ${currentAccount.name} cerrada y mesa liberada! Recibo ${savedReceipt.id} archivado.`)
      setTimeout(() => setNotification(''), 5000)
    }
  }

  // Reimprimir recibo del historial
  const handleReprintReceipt = (receipt: SaleReceiptRecord) => {
    setActiveReceipt(receipt)
    setIsPreBill(false)
    setShowTicketModal(true)
  }

  const changeDue = Math.max(0, cashReceived - effectiveAmount)

  // Cuentas con consumo o activas
  const activeTables = tables.filter((t: TableState) => t.status === 'occupied' || t.total > 0)

  return (
    <div className="space-y-6">
      {/* Cabecera */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2 border-b border-zinc-800">
        <div>
          <div className="flex items-center space-x-2 text-xs font-bold text-amber-500 uppercase tracking-widest mb-1">
            <ReceiptText className="w-4 h-4" />
            <span>Módulo de Facturación & Cobros • Operador Único</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
            Cuentas, Cobros & Cierre
          </h2>
          <p className="text-zinc-400 text-xs sm:text-sm mt-0.5">
            Selecciona la mesa a cobrar, ingresa pagos totales o abonos parciales y cierra la cuenta al quedar en saldo $0.
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <Link
            href="/ventas"
            className="flex items-center space-x-1.5 bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-zinc-300 font-bold px-3.5 py-2 rounded-xl transition-all text-xs"
          >
            <span>+ Tomar Pedido</span>
          </Link>
          <Link
            href="/mesas"
            className="flex items-center space-x-1.5 bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-zinc-300 font-bold px-3.5 py-2 rounded-xl transition-all text-xs"
          >
            <span>Ver Mesas</span>
          </Link>
        </div>
      </div>

      {/* Notificación si existe */}
      {notification && (
        <div className="p-3 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center space-x-2 animate-fadeIn">
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{notification}</span>
        </div>
      )}

      {/* Banner si el turno de caja está cerrado */}
      {barData.cash?.status === 'closed' && (
        <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              <strong>Aviso de Caja:</strong> El turno de caja está cerrado. Puedes abrir un nuevo turno para realizar el arqueo.
            </span>
          </div>
          <Link
            href="/caja"
            className="text-amber-400 hover:text-white font-bold underline text-xs whitespace-nowrap ml-3"
          >
            Ir a Caja →
          </Link>
        </div>
      )}

      {/* Grid Principal: Lista de Cuentas Abiertas (izq) y Panel de Cobro Detallado (der) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Selector de Cuentas Abiertas (4 cols) */}
        <div className="lg:col-span-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-zinc-400 uppercase tracking-wider">Cuentas por Cobrar</h3>
            <span className="text-xs bg-zinc-800 text-amber-400 font-bold px-2 py-0.5 rounded-full border border-zinc-700">
              {activeTables.length} mesas activas
            </span>
          </div>

          <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
            {activeTables.length === 0 ? (
              <div className="rock-card p-6 rounded-2xl text-center text-zinc-500 text-xs">
                No hay mesas ocupadas en este momento.
                <div className="mt-2">
                  <Link href="/mesas" className="text-amber-400 font-bold underline">
                    Abrir una mesa en el salón
                  </Link>
                </div>
              </div>
            ) : (
              activeTables.map((acc: TableState) => {
                const isSelected = acc.id === selectedTableId
                const isSettled = acc.total > 0 && acc.pending === 0

                return (
                  <div
                    key={acc.id}
                    onClick={() => {
                      setSelectedTableId(acc.id)
                      setCustomAmount(null)
                    }}
                    className={`rock-card p-4 rounded-2xl transition-all cursor-pointer border-l-4 ${
                      isSelected
                        ? 'border-l-red-600 bg-zinc-900 shadow-lg shadow-red-900/10 ring-1 ring-red-500'
                        : isSettled
                        ? 'border-l-emerald-500 hover:border-l-emerald-400'
                        : 'border-l-amber-500 hover:border-l-amber-400'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <div>
                        <span className="font-bold text-white text-base block">{acc.name}</span>
                        {acc.customerName && (
                          <span className="text-[11px] font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-md border border-amber-500/20 inline-block mt-0.5">
                            👤 {acc.customerName}
                          </span>
                        )}
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                          isSettled
                            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                            : acc.paid > 0
                            ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                            : 'bg-red-500/20 text-red-400 border border-red-500/30'
                        }`}
                      >
                        {isSettled ? 'Saldada ($0)' : acc.paid > 0 ? 'Con Abonos' : 'Pendiente'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs text-zinc-400 mt-2">
                      <span>Total: <strong className="text-white">{formatCOP(acc.total)}</strong></span>
                      <span>
                        Saldo:{' '}
                        <strong className={acc.pending > 0 ? 'text-amber-400 font-bold' : 'text-emerald-400 font-bold'}>
                          {formatCOP(acc.pending)}
                        </strong>
                      </span>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>

        {/* Panel de Cobro y Liquidación (8 cols) */}
        <div className="lg:col-span-8 space-y-5">
          {currentAccount ? (
            <div className="rock-card p-6 rounded-2xl space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-zinc-800">
                <div>
                  <div className="flex items-center space-x-2">
                    <h3 className="font-black text-xl text-white">{currentAccount.name}</h3>
                    {currentAccount.customerName && (
                      <span className="text-xs bg-amber-500/15 text-amber-400 px-2.5 py-0.5 rounded-full font-bold border border-amber-500/30">
                        👤 {currentAccount.customerName}
                      </span>
                    )}
                    <span className="text-xs bg-red-600/20 text-red-400 px-2.5 py-0.5 rounded-full font-bold border border-red-600/30">
                      {currentAccount.status === 'occupied' ? 'Ocupada' : 'Disponible'}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400 mt-1">
                    Operador: <strong className="text-white">Cajero Principal</strong> • {currentAccount.openedAt || 'Hoy'}
                  </p>
                </div>

                <div className="flex items-center space-x-3">
                  <button
                    type="button"
                    onClick={handleViewPreBill}
                    title="Ver o imprimir pre-cuenta para llevar a la mesa"
                    className="flex items-center space-x-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 hover:text-white px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-sm"
                  >
                    <Printer className="w-3.5 h-3.5 text-amber-400" />
                    <span>Pre-Cuenta / Ticket</span>
                  </button>

                  {/* Indicadores Financieros de la Cuenta */}
                  <div className="flex items-center space-x-4 bg-zinc-950/80 p-2.5 rounded-xl border border-zinc-800">
                    <div>
                      <p className="text-[10px] text-zinc-500 uppercase font-bold">Total Neto</p>
                      <p className="text-sm font-black text-white">{formatCOP(netTotalWithDiscount)}</p>
                    </div>
                    <div className="border-l border-zinc-800 pl-3">
                      <p className="text-[10px] text-emerald-400 uppercase font-bold">Abonado</p>
                      <p className="text-sm font-black text-emerald-400">{formatCOP(currentAccount.paid)}</p>
                    </div>
                    <div className="border-l border-zinc-800 pl-3">
                      <p className="text-[10px] text-amber-500 uppercase font-bold">Saldo</p>
                      <p className="text-sm font-black text-amber-400">{formatCOP(netPendingAfterDiscount)}</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Consumo y Abonos en 2 columnas */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Detalle de Artículos */}
                <div className="bg-zinc-950/50 p-4 rounded-xl border border-zinc-800/80 space-y-2">
                  <p className="text-xs font-bold text-zinc-300 uppercase tracking-wider mb-2">
                    Artículos ({currentAccount.items?.length || 0})
                  </p>
                  {!currentAccount.items || currentAccount.items.length === 0 ? (
                    <p className="text-xs text-zinc-500 py-4 text-center">No hay artículos registrados.</p>
                  ) : (
                    <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                      {currentAccount.items.map((it, idx) => (
                        <div key={idx} className="flex items-center justify-between text-xs py-1 border-b border-zinc-900 last:border-0">
                          <div>
                            <p className="font-bold text-white">{it.name}</p>
                            <p className="text-[10px] text-zinc-500">{it.quantity} x {formatCOP(it.unitPrice)}</p>
                          </div>
                          <span className="font-black text-zinc-200">{formatCOP(it.subtotal)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Historial de Pagos / Abonos Registrados */}
                <div className="bg-zinc-950/50 p-4 rounded-xl border border-zinc-800/80 space-y-2">
                  <p className="text-xs font-bold text-zinc-300 uppercase tracking-wider mb-2">Abonos Realizados</p>
                  {!currentAccount.payments || currentAccount.payments.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-28 text-center text-zinc-500">
                      <AlertCircle className="w-5 h-5 mb-1 opacity-50" />
                      <p className="text-xs">No hay abonos registrados aún en esta mesa.</p>
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                      {currentAccount.payments.map((pay) => (
                        <div key={pay.id} className="p-2.5 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-between text-xs">
                          <div className="flex items-center space-x-2">
                            <CheckCircle className="w-4 h-4 text-emerald-400" />
                            <div>
                              <p className="font-bold text-white">{pay.method}</p>
                              <p className="text-[10px] text-zinc-500">{pay.timestamp} • Por {pay.operator}</p>
                            </div>
                          </div>
                          <span className="font-black text-emerald-400">+{formatCOP(pay.amount)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Módulo de Registro de Pago */}
              <div className="bg-zinc-900/90 p-5 rounded-2xl border border-zinc-800 space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-white text-sm uppercase tracking-wide flex items-center space-x-2">
                    <CreditCard className="w-4 h-4 text-red-500" />
                    <span>Registrar Pago / Abono</span>
                  </h4>
                  <span className="text-xs text-zinc-400">
                    Saldo por Cobrar: <strong className="text-amber-400 font-bold">{formatCOP(netPendingAfterDiscount)}</strong>
                  </span>
                </div>

                {/* Selector de Descuentos & Happy Hours (Predeterminados + Personalizados del Local) */}
                <div className="bg-zinc-950/70 p-3.5 rounded-xl border border-zinc-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-amber-400">
                      🎉 Descuentos & Happy Hours (Predeterminados y del Local)
                    </span>
                    <Link
                      href="/configuracion"
                      className="text-[10px] text-zinc-400 hover:text-amber-400 underline font-semibold"
                    >
                      + Crear Happy Hour / Promo
                    </Link>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {availableDiscounts.map((disc) => {
                      const isSelected = currentAccount.appliedDiscountId === disc.id
                      return (
                        <button
                          key={disc.id}
                          type="button"
                          onClick={() => handleToggleAccountDiscount(disc.id)}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all border cursor-pointer flex items-center space-x-1 ${
                            isSelected
                              ? 'bg-amber-500 text-black border-amber-400 shadow-md shadow-amber-900/30'
                              : 'bg-zinc-900 text-zinc-300 border-zinc-800 hover:border-amber-500/50 hover:text-white'
                          }`}
                        >
                          <span>{disc.isHappyHour ? '🍹' : '🏷️'}</span>
                          <span>{disc.name}</span>
                          {disc.isPreset && (
                            <span
                              className={`text-[9px] px-1 rounded ${
                                isSelected ? 'bg-black/20 text-black' : 'bg-zinc-800 text-zinc-400'
                              }`}
                            >
                              Base
                            </span>
                          )}
                        </button>
                      )
                    })}
                  </div>
                  {selectedDiscount && discountAmount > 0 && (
                    <div className="flex items-center justify-between text-xs pt-1 text-emerald-400 font-bold">
                      <span>✓ Aplicado: {selectedDiscount.name}</span>
                      <span>Ahorro: - {formatCOP(discountAmount)}</span>
                    </div>
                  )}
                </div>

                {/* Selector de Método de Pago */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: 'Efectivo', icon: DollarSign, color: 'text-emerald-400' },
                    { id: 'Nequi / Daviplata', icon: Smartphone, color: 'text-purple-400' },
                    { id: 'Tarjeta Débito/Crédito', icon: CreditCard, color: 'text-blue-400' },
                    { id: 'Transferencia Bancaria', icon: Landmark, color: 'text-amber-400' },
                  ].map((m) => {
                    const Icon = m.icon
                    const isSelected = paymentMethod === m.id
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setPaymentMethod(m.id)}
                        className={`flex flex-col items-center justify-center p-3 rounded-xl border text-xs font-bold space-y-1 transition-all cursor-pointer ${
                          isSelected
                            ? 'border-red-600 bg-red-600/20 text-white shadow-md shadow-red-900/20'
                            : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-white'
                        }`}
                      >
                        <Icon className={`w-4 h-4 ${m.color}`} />
                        <span>{m.id}</span>
                      </button>
                    )
                  })}
                </div>

                {/* Monto a Cobrar y Calculadora de Cambio */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div>
                    <label className="text-xs font-semibold text-zinc-400 block mb-1.5">Monto a Abonar (COP)</label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500 font-bold text-sm">$</span>
                      <input
                        type="number"
                        value={effectiveAmount}
                        onChange={(e) => setCustomAmount(Number(e.target.value))}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-xl pl-8 pr-4 py-2.5 text-base font-black text-white focus:outline-none focus:border-red-500"
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      <button
                        type="button"
                        onClick={() => setCustomAmount(netPendingAfterDiscount)}
                        className="text-[10px] font-bold bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white px-2.5 py-1 rounded-md cursor-pointer"
                      >
                        Pagar Saldo ({formatCOP(netPendingAfterDiscount)})
                      </button>
                      <button
                        type="button"
                        onClick={() => setCustomAmount(20000)}
                        className="text-[10px] font-bold bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white px-2.5 py-1 rounded-md cursor-pointer"
                      >
                        $ 20.000
                      </button>
                      <button
                        type="button"
                        onClick={() => setCustomAmount(50000)}
                        className="text-[10px] font-bold bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white px-2.5 py-1 rounded-md cursor-pointer"
                      >
                        $ 50.000
                      </button>
                    </div>
                  </div>

                  {paymentMethod === 'Efectivo' ? (
                    <div>
                      <label className="text-xs font-semibold text-zinc-400 block mb-1.5">
                        Efectivo Recibido (Cálculo de Cambio)
                      </label>
                      <div className="relative">
                        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500 font-bold text-sm">$</span>
                        <input
                          type="number"
                          value={cashReceived}
                          onChange={(e) => setCashReceived(Number(e.target.value))}
                          className="w-full bg-zinc-950 border border-zinc-800 rounded-xl pl-8 pr-4 py-2.5 text-base font-black text-white focus:outline-none focus:border-red-500"
                        />
                      </div>
                      <p className="text-xs text-zinc-400 mt-2">
                        Cambio / Vueltos al cliente:{' '}
                        <strong className="text-emerald-400 font-black">{formatCOP(changeDue)}</strong>
                      </p>
                    </div>
                  ) : (
                    <div className="flex flex-col justify-center bg-zinc-950/60 p-4 rounded-xl border border-zinc-800/60 text-xs">
                      <p className="font-bold text-zinc-300 mb-1">Pago Electrónico ({paymentMethod})</p>
                      <p className="text-zinc-500 text-[11px]">
                        Verifica el comprobante en tu pantalla o comprobante del datáfono antes de confirmar.
                      </p>
                    </div>
                  )}
                </div>

                {/* Opción de Propina Voluntaria Sugerida */}
                <div className="bg-zinc-950/70 p-3.5 rounded-xl border border-zinc-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <div className="flex items-center space-x-2">
                      <span className="text-xs font-bold text-white block">Propina Voluntaria Sugerida</span>
                      <div className="flex items-center space-x-1">
                        {[5, 10, 15].map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            onClick={() => {
                              setTipPercent(pct)
                              setAddTip(true)
                            }}
                            className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all cursor-pointer ${
                              tipPercent === pct && addTip
                                ? 'bg-amber-500 text-black'
                                : 'bg-zinc-800 text-zinc-400 hover:text-white'
                            }`}
                          >
                            {pct}%
                          </button>
                        ))}
                      </div>
                    </div>
                    <span className="text-[11px] text-zinc-400 mt-0.5 block">
                      Monto ({tipPercent}%):{' '}
                      <strong className="text-amber-400 font-bold">
                        {formatCOP(Math.round(((currentAccount.total || 0) * tipPercent) / 100))}
                      </strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAddTip(!addTip)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                      addTip
                        ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                        : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
                    }`}
                  >
                    {addTip ? `✓ Incluida (${tipPercent}%)` : '+ Añadir Propina'}
                  </button>
                </div>

                {/* Botones de Acción */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-zinc-800">
                  <button
                    type="button"
                    onClick={handleRegisterPayment}
                    disabled={effectiveAmount <= 0}
                    className={`flex items-center justify-center space-x-2 font-bold py-3 rounded-xl transition-all text-sm ${
                      effectiveAmount > 0
                        ? 'bg-gradient-to-r from-red-600 to-amber-600 hover:from-red-500 hover:to-amber-500 text-white shadow-lg shadow-red-900/30 cursor-pointer active:scale-95'
                        : 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
                    }`}
                  >
                    <CheckCircle className="w-4 h-4" />
                    <span>Confirmar Pago de {formatCOP(effectiveAmount)}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCloseAndFreeTable}
                    disabled={netPendingAfterDiscount > 0}
                    className={`flex items-center justify-center space-x-2 font-bold py-3 rounded-xl transition-all text-sm ${
                      netPendingAfterDiscount === 0
                        ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-900/30 cursor-pointer active:scale-95'
                        : 'bg-zinc-800 text-zinc-500 cursor-not-allowed border border-zinc-700/40'
                    }`}
                  >
                    <Printer className="w-4 h-4" />
                    <span>
                      {netPendingAfterDiscount === 0
                        ? 'Cerrar Cuenta y Emitir Factura'
                        : 'Pendiente saldo para cerrar'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="rock-card p-8 rounded-2xl text-center text-zinc-500">
              Selecciona una cuenta a la izquierda para ver el detalle y registrar pagos.
            </div>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* SECCIÓN: HISTORIAL DE CUENTAS CERRADAS DEL TURNO */}
      {/* ========================================================================= */}
      <div className="rock-card p-5 rounded-2xl space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
          <div className="flex items-center space-x-2">
            <History className="w-4 h-4 text-amber-500" />
            <h3 className="font-bold text-white text-base">Cuentas Cerradas del Turno ({closedSales.length})</h3>
          </div>
          <span className="text-[11px] text-zinc-400">Facturas archivadas listas para reimpresión</span>
        </div>

        {closedSales.length === 0 ? (
          <p className="text-xs text-zinc-500 text-center py-4">
            Aún no se han cerrado cuentas en este turno. Al cerrar una mesa saldada, se archivará aquí automáticamente.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-950/80 text-zinc-400 font-bold uppercase tracking-wider text-[10px] border-b border-zinc-800">
                <tr>
                  <th className="py-2.5 px-3">Nº Factura</th>
                  <th className="py-2.5 px-3">Mesa</th>
                  <th className="py-2.5 px-3">Cliente</th>
                  <th className="py-2.5 px-3">Hora Cierre</th>
                  <th className="py-2.5 px-3">Ítems</th>
                  <th className="py-2.5 px-3 text-right">Total Facturado</th>
                  <th className="py-2.5 px-3 text-center">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60 font-medium">
                {closedSales.map((sale) => (
                  <tr key={sale.id} className="hover:bg-zinc-900/40 transition-colors">
                    <td className="py-2.5 px-3 font-mono font-bold text-amber-400">{sale.id}</td>
                    <td className="py-2.5 px-3 text-white font-bold">{sale.tableName}</td>
                    <td className="py-2.5 px-3 font-semibold text-zinc-300">
                      {sale.customerName ? (
                        <span className="text-amber-400 font-bold flex items-center space-x-1">
                          <span>👤</span>
                          <span>{sale.customerName}</span>
                        </span>
                      ) : (
                        <span className="text-zinc-500 italic">-</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-zinc-400">{sale.closedAt}</td>
                    <td className="py-2.5 px-3 text-zinc-300">
                      {sale.items.length} productos ({sale.items.reduce((acc, it) => acc + it.quantity, 0)} uds)
                    </td>
                    <td className="py-2.5 px-3 text-right font-black text-emerald-400">
                      {formatCOP(sale.total)}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <button
                        type="button"
                        onClick={() => handleReprintReceipt(sale)}
                        className="inline-flex items-center space-x-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors"
                      >
                        <Printer className="w-3 h-3 text-amber-400" />
                        <span>Reimprimir</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* MODAL: TICKET TÉRMICO / FACTURA DE VENTA ROCK BAR */}
      {/* ========================================================================= */}
      {showTicketModal && activeReceipt && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="rock-card w-full max-w-md p-6 rounded-3xl border border-zinc-700 shadow-2xl relative space-y-4 animate-scaleUp">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
              <div className="flex items-center space-x-2">
                <FileText className="w-5 h-5 text-amber-400" />
                <h3 className="font-bold text-white text-base">
                  {isPreBill ? 'Pre-Cuenta de Consumo' : 'Comprobante de Venta'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowTicketModal(false)}
                className="text-zinc-500 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Recibo Formato Térmico */}
            <div className="bg-white text-black p-5 rounded-xl font-mono text-xs shadow-inner space-y-3">
              <div className="text-center space-y-0.5 border-b border-dashed border-zinc-400 pb-2">
                <p className="font-black text-base tracking-wider">{settings.barName}</p>
                <p className="text-[10px] text-zinc-600">NIT: {settings.nit}</p>
                <p className="text-[10px] text-zinc-600">{settings.address}</p>
                <p className="text-[10px] text-zinc-600">{settings.phone}</p>
                <div className="pt-1 font-bold text-[11px]">
                  {isPreBill ? '*** PRE-CUENTA DE COBRO ***' : `FACTURA DE VENTA: ${activeReceipt.id}`}
                </div>
              </div>

              <div className="text-[10px] space-y-0.5 border-b border-dashed border-zinc-400 pb-2">
                <div className="flex justify-between">
                  <span>Mesa: <strong>{activeReceipt.tableName}</strong></span>
                  <span>Hora: {activeReceipt.closedAt}</span>
                </div>
                {activeReceipt.customerName && (
                  <div className="text-zinc-800 font-bold">
                    Cliente: <span>{activeReceipt.customerName}</span>
                  </div>
                )}
                <div>Atendido por: {activeReceipt.operator}</div>
              </div>

              {/* Detalle de Productos */}
              <div className="space-y-1.5 border-b border-dashed border-zinc-400 pb-2 text-[11px]">
                <div className="grid grid-cols-12 font-bold text-zinc-700 text-[10px] pb-1">
                  <span className="col-span-2">CANT</span>
                  <span className="col-span-6">DESCRIPCIÓN</span>
                  <span className="col-span-4 text-right">TOTAL</span>
                </div>
                {activeReceipt.items.map((it, idx) => (
                  <div key={idx} className="grid grid-cols-12 text-[10px]">
                    <span className="col-span-2">{it.quantity}x</span>
                    <span className="col-span-6 truncate font-sans">{it.name}</span>
                    <span className="col-span-4 text-right">{formatCOP(it.subtotal)}</span>
                  </div>
                ))}
              </div>

              {/* Totales */}
              <div className="space-y-1 text-right text-[11px] pt-1">
                <div className="flex justify-between">
                  <span>Subtotal:</span>
                  <span>{formatCOP(activeReceipt.subtotal)}</span>
                </div>
                {activeReceipt.discountAmount && activeReceipt.discountAmount > 0 && (
                  <div className="flex justify-between text-zinc-800 font-bold">
                    <span>Desc. ({activeReceipt.discountName || 'Promo'}):</span>
                    <span>-{formatCOP(activeReceipt.discountAmount)}</span>
                  </div>
                )}
                {activeReceipt.tip > 0 && (
                  <div className="flex justify-between text-zinc-700">
                    <span>Propina Voluntaria:</span>
                    <span>{formatCOP(activeReceipt.tip)}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-black border-t border-black pt-1">
                  <span>TOTAL A PAGAR:</span>
                  <span>{formatCOP(activeReceipt.total)}</span>
                </div>
              </div>

              {/* Métodos de Pago */}
              {activeReceipt.payments && activeReceipt.payments.length > 0 && (
                <div className="border-t border-dashed border-zinc-400 pt-2 text-[10px] space-y-0.5">
                  <p className="font-bold">Pagos Registrados:</p>
                  {activeReceipt.payments.map((pay, idx) => (
                    <div key={idx} className="flex justify-between text-zinc-700">
                      <span>• {pay.method}:</span>
                      <span>{formatCOP(pay.amount)}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Pie de Ticket */}
              <div className="text-center text-[10px] pt-2 border-t border-dashed border-zinc-400 text-zinc-600">
                <p>{settings.footerText}</p>
                <p className="text-[9px] text-zinc-500 mt-1">Software POS Rock Bar • Operación Local</p>
              </div>
            </div>

            {/* Botones del Modal */}
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => setShowTicketModal(false)}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold text-zinc-400 hover:text-white bg-zinc-800 hover:bg-zinc-700 transition-colors cursor-pointer"
              >
                Cerrar
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="flex items-center space-x-2 px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-red-600 to-amber-600 hover:from-red-500 hover:to-amber-500 shadow-lg shadow-red-900/30 transition-all cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Imprimir Ticket</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
