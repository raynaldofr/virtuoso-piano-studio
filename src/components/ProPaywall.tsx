import React, { useState } from 'react';
import { Check, Crown, X } from 'lucide-react';
import { FREE_SECONDS_PER_DAY } from '../pro/config';
import { ProState } from '../pro/usePro';
import { ALL_PLAYABLE_LESSONS } from '../data/curriculum';
import { getBuiltInCollectionSongs } from '../data/songCollection';

const FREE_MINUTES = Math.round(FREE_SECONDS_PER_DAY / 60);

const FEATURES: string[] = [
  `${ALL_PLAYABLE_LESSONS.length} materi dan lagu terpandu`,
  `${getBuiltInCollectionSongs().length} lagu lengkap di Koleksi Lagu`,
  'Impor file MIDI milikmu',
  'Deteksi nada piano asli lewat mikrofon',
  'Studio bebas main dan game nada',
];

const rupiah = (n: number) => `Rp${n.toLocaleString('id-ID')}`;

export const formatDate = (ms: number) =>
  new Date(ms).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

interface ProPaywallProps {
  pro: ProState;
  signedIn: boolean;
  /** true when today's free time is used up: the paywall can't be dismissed. */
  locked: boolean;
  signInError: string | null;
  onClose: () => void;
  onSignIn: () => void;
  onLogout: () => void;
}

export const ProPaywall: React.FC<ProPaywallProps> = ({
  pro,
  signedIn,
  locked,
  signInError,
  onClose,
  onSignIn,
  onLogout,
}) => {
  const [code, setCode] = useState('');
  const { status, busy, isPro } = pro;
  const error = pro.error ?? (signedIn ? null : signInError);
  const pending = status?.pending ?? null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="pro-title">
      <div className="modal-card pro-card">
        <div className="modal-header">
          <div>
            <div className="hero-kicker">Virtuoso Piano PRO</div>
            <h2 id="pro-title" className="modal-title" style={{ marginTop: 4 }}>
              {isPro
                ? 'PRO kamu aktif'
                : locked
                  ? `Waktu gratis ${FREE_MINUTES} menit hari ini sudah habis`
                  : 'Main piano tanpa batas waktu'}
            </h2>
          </div>
          {!locked && (
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={onClose}
              aria-label="Tutup"
            >
              <X size={18} />
            </button>
          )}
        </div>

        {isPro && pro.proUntil > 0 && (
          <p className="pro-note">Berlaku sampai {formatDate(pro.proUntil)}.</p>
        )}
        {locked && (
          <p className="pro-note">
            Lanjutkan sekarang dengan PRO, atau kembali besok untuk {FREE_MINUTES} menit gratis lagi.
          </p>
        )}

        {pending ? (
          <div className="pro-qr">
            <strong>Bayar {rupiah(pending.amount)} dengan QRIS</strong>
            <img src={pending.qrUrl} alt="Kode QRIS pembayaran PRO" width={240} height={240} />
            <p>
              Pindai dengan aplikasi bank atau e-wallet. Jika membayar dari HP ini, screenshot kode
              lalu pilih dari galeri di aplikasi pembayaranmu.
            </p>
            <p role="status">Menunggu pembayaran. PRO terbuka otomatis setelah pembayaran masuk.</p>
          </div>
        ) : (
          <>
            <table className="pro-table">
              <thead>
                <tr>
                  <th scope="col">Fitur</th>
                  <th scope="col">FREE</th>
                  <th scope="col" className="pro-col">
                    PRO
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr className="pro-row-main">
                  <th scope="row">Waktu main</th>
                  <td>{FREE_MINUTES} menit per hari</td>
                  <td className="pro-col">Tanpa batas</td>
                </tr>
                {FEATURES.map((label) => (
                  <tr key={label}>
                    <th scope="row">{label}</th>
                    <td>Selama {FREE_MINUTES} menit</td>
                    <td className="pro-col">
                      <Check size={18} aria-label="Tanpa batas" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {status && (
              <p className="pro-price">
                {status.priceIdr < status.normalPriceIdr && (
                  <>
                    <span className="pro-price-label">
                      Harga promo
                      {status.saleEnds &&
                        !status.promoApplied &&
                        ` sampai ${formatDate(Date.parse(status.saleEnds))}`}
                    </span>
                    <s aria-label={`Harga normal ${rupiah(status.normalPriceIdr)}`}>
                      {rupiah(status.normalPriceIdr)}
                    </s>{' '}
                  </>
                )}
                <strong>{rupiah(status.priceIdr)}</strong> untuk {status.durationDays} hari. Tidak
                ada tagihan otomatis; perpanjang kapan saja.
                {status.promoApplied && <span className="pro-promo-ok">Kode promo aktif</span>}
              </p>
            )}

            {error && (
              <div role="alert" className="alert-banner warning">
                {error}
              </div>
            )}

            {!signedIn ? (
              <button type="button" className="btn btn-primary pro-cta" onClick={onSignIn}>
                Masuk dengan Google untuk berlangganan
              </button>
            ) : status && !status.configured ? (
              <p className="pro-note">Pembayaran QRIS belum diaktifkan oleh pengelola aplikasi.</p>
            ) : (
              <button
                type="button"
                id="pro-pay-btn"
                className="btn btn-primary pro-cta"
                disabled={busy}
                onClick={() => void pro.startPayment()}
              >
                <Crown size={16} />
                <span>
                  {busy ? 'Membuat kode QRIS...' : isPro ? 'Perpanjang dengan QRIS' : 'Bayar dengan QRIS'}
                </span>
              </button>
            )}

            {signedIn && status?.configured && (
              <form
                className="pro-code"
                onSubmit={(e) => {
                  e.preventDefault();
                  void pro.redeemCode(code);
                }}
              >
                <label htmlFor="pro-code-input">Punya kode promo?</label>
                <div>
                  <input
                    id="pro-code-input"
                    className="search-input"
                    value={code}
                    maxLength={60}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    onChange={(e) => setCode(e.target.value)}
                  />
                  <button
                    type="submit"
                    className="btn btn-secondary"
                    disabled={busy || !code.trim()}
                  >
                    Pakai
                  </button>
                </div>
              </form>
            )}
          </>
        )}

        {locked && signedIn && (
          <button type="button" className="btn btn-ghost pro-cta" onClick={onLogout}>
            Keluar dari akun ini
          </button>
        )}
      </div>
    </div>
  );
};
