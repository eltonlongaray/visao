// telefone.js — número de WhatsApp pronto pro link wa.me (com o código do país).
// (28/12/2026, caso Alê) Cliente com número dos Estados Unidos (+1) ganhava um 55 na
// frente e o WhatsApp dizia que o número não existe.

// Devolve só dígitos, com o código do país. '' se não tiver número.
//   (51) 99999-0000     → 5551999990000   (Brasil: põe o 55)
//   1 (212) 555-0100    → 12125550100     (EUA/Canadá: fica como está)
//   +34 612 345 678     → 34612345678     (com "+": fica como está)
export function numeroZap(contato) {
  const txt = String(contato || '').trim();
  const d = txt.replace(/\D/g, '').replace(/^0+/, '');   // "051 9…" (0 do DDD) também
  if (!d) return '';
  if (d.length > 11) return d;                            // já veio com o código do país
  // Celular do Brasil com DDD tem 11 dígitos e o 3º é sempre 9; 11 dígitos sem esse 9 é de fora.
  const deFora = d.length === 11 && d[2] !== '9' && (txt.startsWith('+') || /^1[2-9]\d{2}[2-9]\d{6}$/.test(d));
  return deFora ? d : '55' + d;
}
