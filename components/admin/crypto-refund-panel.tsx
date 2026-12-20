'use client';

import { useEffect, useState } from 'react';
import { transactionsApi, type RefundSettlementRequest, type SellCryptoTransaction } from '@/lib/api/client';

export function CryptoRefundPanel({ tx, onUpdated }: {
  tx: SellCryptoTransaction;
  onUpdated: () => Promise<void>;
}) {
  const refund = tx.refund;
  const [providers, setProviders] = useState<string[]>([]);
  const [usdt, setUsdt] = useState('');
  const [reference, setReference] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  const [destination, setDestination] = useState<'wallet' | 'bank'>('wallet');
  const [provider, setProvider] = useState('manual');
  const [rate, setRate] = useState('');
  const [reason, setReason] = useState('');
  const [fee, setFee] = useState('0');
  const [bank, setBank] = useState({ account_number: '', bank_code: '', account_name: '', bank_name: '' });
  const [evidence, setEvidence] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  useEffect(() => {
    let active = true;
    if (refund?.state === 'received') {
      transactionsApi.getRefundProviders().then(r => { if (active) setProviders(r.data ?? []); })
        .catch(() => { if (active) setError('Could not load payout providers.'); });
    }
    return () => { active = false; };
  }, [refund?.state]);
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true); setError('');
    try { await action(); setConfirmed(false); await onUpdated(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Request failed.'); }
    finally { setBusy(false); }
  };
  const settle = () => {
    const body: RefundSettlementRequest = {
      usdt, fee_ngn: fee, destination,
      ...(rate ? { rate, reason } : {}),
      ...(destination === 'bank' ? { provider, bank, ...(provider === 'manual' ? { payment_reference: paymentReference, evidence } : {}) } : {}),
    };
    return run(() => transactionsApi.settleRefund(tx.id, body));
  };
  const needsOverride = tx.cryptoCurrency !== 'USDT' || tx.fiatCurrency !== 'NGN';
  const estimate = Number(usdt) * Number(rate || (needsOverride ? 0 : tx.rate)) - Number(fee);
  const input = (label: string, value: string, update: (value: string) => void, placeholder = '') => (
    <label className="block text-xs font-medium text-gray-700">{label}
      <input className="mt-1 w-full rounded border border-gray-300 p-2 text-sm" value={value}
        placeholder={placeholder} onChange={e => update(e.target.value)} />
    </label>
  );
  return <section className="my-4 space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4">
    <h3 className="font-semibold">Provider refund and customer settlement</h3>
    <p className="text-xs">Internal admin information. Verify the funds reached the company before paying the customer.</p>
    {refund && <p className="text-sm">State: {refund.state} · Provider: {refund.providerStatus}</p>}
    {refund?.state === 'awaiting_receipt' && <>
      {input('Company USDT received', usdt, setUsdt)}
      {input('Company receipt reference', reference, setReference)}
      <button disabled={busy || !usdt || !reference} onClick={() => run(() => transactionsApi.receiveRefund(tx.id, { usdt, reference }))}
        className="rounded bg-gray-900 px-3 py-2 text-sm text-white disabled:opacity-50">Record verified receipt</button>
    </>}
    {refund?.state === 'received' && <>
      <p className="text-xs">Verified company receipt: {refund.receivedUsdt} USDT</p>
      {input('Settlement USDT', usdt, setUsdt)}
      <label className="block text-xs">Destination
        <select className="mt-1 w-full rounded border p-2" value={destination} onChange={e => setDestination(e.target.value as 'wallet' | 'bank')}>
          <option value="wallet">ChangPay NGN wallet</option><option value="bank">Bank account</option>
        </select>
      </label>
      {input('Override rate (optional, permission required)', rate, setRate, needsOverride ? 'Required NGN per USDT' : String(tx.rate))}
      {rate && input('Override reason', reason, setReason)}
      {input('Fee in NGN', fee, setFee)}
      {destination === 'bank' && <>
        <label className="block text-xs">Payout provider
          <select className="mt-1 w-full rounded border p-2" value={provider} onChange={e => setProvider(e.target.value)}>
            <option value="manual">Already paid manually</option>
            {providers.map(p => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>
        {(['account_number', 'bank_code', 'account_name', 'bank_name'] as const).map(k =>
          <div key={k}>{input(k.replaceAll('_', ' '), bank[k], v => setBank(old => ({ ...old, [k]: v })))}</div>)}
        {provider === 'manual' && <>{input('Payment reference', paymentReference, setPaymentReference)}{input('Payment evidence', evidence, setEvidence)}</>}
      </>}
      <p className="text-sm">Estimated net NGN: {Number.isFinite(estimate) && estimate > 0 ? estimate.toFixed(2) : '—'}. Server verifies the final amount.</p>
      <label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} /> I have verified the destination and settlement amount.</label>
      <button disabled={busy || !confirmed || !usdt || (needsOverride && !rate) || (!!rate && !reason)} onClick={settle}
        className="rounded bg-gray-900 px-3 py-2 text-sm text-white disabled:opacity-50">Confirm settlement</button>
    </>}
    {refund && ['submitting', 'processing', 'review'].includes(refund.state) &&
      <button disabled={busy} onClick={() => run(() => transactionsApi.reconcileRefund(tx.id))}
        className="rounded border px-3 py-2 text-sm">Check payout status</button>}
    {refund && <details className="text-xs"><summary>Audit history</summary>
      {refund.events.map(event => <p className="mt-2 break-all" key={event.id}>
        {event.created_at} · {event.event} · Admin {event.admin_id ?? 'provider'} · {JSON.stringify(event.details)}
      </p>)}
    </details>}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
  </section>;
}
