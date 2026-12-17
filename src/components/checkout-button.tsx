'use client';

import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';

export function CheckoutButton(props: { clientKey: string; customerKey: string; order: string; name: string; amount: number; resultUrl: string; expiresAt: string }) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setExpired(true), Math.max(0, new Date(props.expiresAt).getTime() - Date.now()));
    return () => window.clearTimeout(timer);
  }, [props.expiresAt]);

  async function pay() {
    if (busy || expired || Date.now() >= new Date(props.expiresAt).getTime()) return;
    setBusy(true);
    setNotice('');
    try {
      const { loadTossPayments } = await import('@tosspayments/tosspayments-sdk');
      const toss = await loadTossPayments(props.clientKey);
      const failUrl = new URL(props.resultUrl);
      failUrl.searchParams.set('checkout', props.order);
      await toss.payment({ customerKey: props.customerKey }).requestPayment({
        method: 'CARD', amount: { currency: 'KRW', value: props.amount }, orderId: props.order,
        orderName: props.name, successUrl: props.resultUrl, failUrl: failUrl.toString(),
        card: { useEscrow: false, useCardPoint: false },
      });
    } catch {
      setNotice('결제창을 열지 못했거나 닫혔습니다. 남은 시간 안에 다시 시도할 수 있습니다.');
    } finally {
      setBusy(false);
    }
  }

  return <div>
    <button type="button" className="action action-primary" onClick={pay} disabled={busy || expired}>{expired ? '결제 시간 만료' : busy ? '결제창 여는 중' : '토스 테스트 카드 결제'} <ArrowRight size={18} /></button>
    {notice && <p className="notice" role="status">{notice}</p>}
  </div>;
}
