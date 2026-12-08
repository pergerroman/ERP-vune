import { supabase, isSupabaseConfigured } from '../lib/supabase.js';

const demoQuotes = [
  { id: 'quote-demo-1', quote_number: `PRES-${new Date().getFullYear()}-0014`, client_id: 'casa-nube', prospect_id: null, status: 'approved', currency: 'ARS', items_snapshot: [{ concept: 'Identidad visual', description: 'Sistema de marca', quantity: 1, unit_price: 890000 }], terms_snapshot: 'Validez: 15 días. 50% de anticipo.', total_amount: 890000, created_at: new Date().toISOString() },
  { id: 'quote-demo-2', quote_number: `PRES-${new Date().getFullYear()}-0015`, client_id: 'estudio-sur', prospect_id: null, status: 'sent', currency: 'ARS', items_snapshot: [{ concept: 'Diseño web', description: 'Sitio editorial', quantity: 1, unit_price: 1240000 }], terms_snapshot: 'Validez: 15 días.', total_amount: 1240000, created_at: new Date().toISOString() },
  { id: 'quote-demo-3', quote_number: `PRES-${new Date().getFullYear()}-0016`, client_id: null, prospect_id: 'prospect-demo', status: 'draft', currency: 'ARS', items_snapshot: [{ concept: 'Consultoría', description: 'Sesión inicial', quantity: 2, unit_price: 85000 }], terms_snapshot: '', total_amount: 170000, created_at: new Date().toISOString() },
];
let demoSequence = 17;

export async function listQuotes() {
  if (!isSupabaseConfigured()) return demoQuotes;
  const { data, error } = await supabase.from('quotes').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}
export async function getQuote(id) {
  if (!isSupabaseConfigured()) return demoQuotes.find((quote) => quote.id === id) ?? null;
  const { data, error } = await supabase.from('quotes').select('*').eq('id', id).single();
  if (error) throw error;
  return data;
}
export async function createQuote(input) {
  if (!isSupabaseConfigured()) {
    const quote = { id: crypto.randomUUID(), quote_number: `PRES-${new Date().getFullYear()}-${String(demoSequence++).padStart(4, '0')}`, status: 'draft', currency: 'ARS', created_at: new Date().toISOString(), ...input };
    demoQuotes.unshift(quote);
    return quote;
  }
  const { data, error } = await supabase.from('quotes').insert(input).select().single();
  if (error) throw error;
  return data;
}
export async function updateQuote(id, changes) {
  if (!isSupabaseConfigured()) { const quote = demoQuotes.find((item) => item.id === id); if (quote) Object.assign(quote, changes); return quote ?? null; }
  const { data, error } = await supabase.from('quotes').update(changes).eq('id', id).select().single();
  if (error) throw error;
  return data;
}
export async function duplicateQuote(id) {
  const source = await getQuote(id);
  if (!source) throw new Error('No se encontró el presupuesto.');
  const { id: _id, quote_number: _number, created_at: _created, pdf_url: _pdf, ...copy } = source;
  return createQuote({ ...copy, status: 'draft', total_amount: source.total_amount, items_snapshot: structuredClone(source.items_snapshot ?? []), terms_snapshot: source.terms_snapshot ?? '' });
}
export async function generateQuotePdf(quoteId) {
  if (!isSupabaseConfigured()) return { html: null };
  const { data, error } = await supabase.functions.invoke('generate-quote-pdf', { body: { quote_id: quoteId } });
  if (error) throw error;
  return data;
}
