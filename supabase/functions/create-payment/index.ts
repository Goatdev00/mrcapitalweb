/**
 * MR CAPITAL — Edge Function stub: create-payment (v1 MOCKEADA)
 *
 * Arquitectura prevista para activar pagos (Wompi o Mercado Pago):
 *
 *  1. El arrendador (o el flujo automático al aceptar) llama a esta función
 *     con { contract_id }. Con SUPABASE_SERVICE_ROLE_KEY se valida que el
 *     contrato exista, esté 'accepted' y que quien llama sea parte.
 *  2. Se crea la orden en la pasarela por el valor de commission_cop
 *     (Wompi: POST /v1/payment_links · Mercado Pago: POST /checkout/preferences)
 *     usando el secret de la pasarela (WOMPI_PRIVATE_KEY / MP_ACCESS_TOKEN,
 *     configurados con `supabase secrets set`).
 *  3. Se transiciona el contrato a 'pending_payment' y se devuelve la URL de
 *     pago al frontend.
 *  4. Una segunda función (payment-webhook) recibe el webhook de la pasarela,
 *     verifica la firma (Wompi: header X-Event-Checksum; MP: x-signature),
 *     y al confirmarse el pago transiciona el contrato a 'active'.
 *
 * El estado 'pending_payment' ya existe en el enum contract_status y la
 * máquina de estados del trigger ya acepta accepted → pending_payment → active.
 * Ver README para el procedimiento de activación completo.
 */
Deno.serve((_req: Request) => {
  return new Response(
    JSON.stringify({
      error: 'not_implemented',
      message:
        'La pasarela de pagos está mockeada en v1. El contrato puede activarse manualmente por el arrendador; ver README → "Activar pagos".',
    }),
    { status: 501, headers: { 'Content-Type': 'application/json' } },
  )
})
