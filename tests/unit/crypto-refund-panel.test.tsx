/** @vitest-environment jsdom */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CryptoRefundPanel } from '@/components/admin/crypto-refund-panel';
import type { SellCryptoTransaction } from '@/lib/api/client';

const api = vi.hoisted(() => ({
  getRefundProviders: vi.fn().mockResolvedValue({ data: ['nomba'] }),
  receiveRefund: vi.fn().mockResolvedValue({ status: true }),
  settleRefund: vi.fn().mockResolvedValue({ status: true }),
  reconcileRefund: vi.fn().mockResolvedValue({ status: true }),
}));
vi.mock('@/lib/api/client', () => ({ transactionsApi: api }));

describe('crypto refund panel', () => {
  it('records the company receipt before offering customer settlement', async () => {
    const updated = vi.fn().mockResolvedValue(undefined);
    const tx = { id: 'tx-1', refund: { state: 'awaiting_receipt', providerStatus: 'refunded', events: [] } } as unknown as SellCryptoTransaction;
    render(<CryptoRefundPanel tx={tx} onUpdated={updated} />);
    expect(screen.queryByRole('button', { name: 'Confirm settlement' })).toBeNull();
    fireEvent.change(screen.getByLabelText('Company USDT received'), { target: { value: '10' } });
    fireEvent.change(screen.getByLabelText('Company receipt reference'), { target: { value: 'ref-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Record verified receipt' }));
    await waitFor(() => expect(api.receiveRefund).toHaveBeenCalledWith('tx-1', { usdt: '10', reference: 'ref-1' }));
    await waitFor(() => expect(updated).toHaveBeenCalled());
  });
});
