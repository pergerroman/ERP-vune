import { requireSupabase } from '../lib/supabase.js';

export async function listQuotes() {
  const supabase = requireSupabase();
  const { data, error } = await supabase.from('quotes').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function getQuote(id) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.from('quotes').select('*').eq('id', id).single();
  if (error) throw error;
  return data;
}

export async function createQuote(input) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.from('quotes').insert(input).select().single();
  if (error) throw error;
  return data;
}

export async function updateQuote(id, changes) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.from('quotes').update(changes).eq('id', id).select().single();
  if (error) throw error;
  return data;
}

export async function duplicateQuote(id) {
  const source = await getQuote(id);
  if (!source) throw new Error('No se encontró el presupuesto.');
  const { id: _id, quote_number: _number, created_at: _created, pdf_url: _pdf, ...copy } = source;
  return createQuote({
    ...copy,
    status: 'draft',
    total_amount: source.total_amount,
    items_snapshot: structuredClone(source.items_snapshot ?? []),
    terms_snapshot: source.terms_snapshot ?? '',
  });
}

export async function generateQuotePdf(quoteId) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.functions.invoke('generate-quote-pdf', { body: { quote_id: quoteId } });
  if (error) throw error;
  return data;
}
