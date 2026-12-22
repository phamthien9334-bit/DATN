import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FaListUl, FaSpinner, FaDownload, FaExclamationCircle, FaExternalLinkAlt } from 'react-icons/fa';
import { downloadCsv } from '../common/downloadCsv';

const MAX_IDS = 200;
const EXAMPLE = 'MeGBSS1\n110616119\nLOC110628780\nSWEET';

export default function BatchLookupTool({ onSelectGene }) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  const run = async () => {
    const queries = text.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
    if (queries.length === 0) return;
    if (queries.length > MAX_IDS) {
      setError(t('batch_ui.err_too_many', { max: MAX_IDS }));
      return;
    }
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch('/api/genes/batch-lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ queries }),
      });
      if (!res.ok) throw new Error();
      setResult(await res.json());
    } catch {
      setError(t('batch_ui.err_failed'));
    } finally {
      setLoading(false);
    }
  };

  const exportCsv = () => {
    downloadCsv(
      'cassava_gene_lookup.csv',
      ['query', 'ncbi_gene_id', 'symbol', 'locus_tag', 'chromosome', 'description', 'has_expression'],
      result.rows.map((r) => [r.query, r.uid, r.name, r.locus_tag, r.chromosome, r.description, r.has_expression ? 'yes' : 'no']),
    );
  };

  return (
    <div className="w-full max-w-4xl mx-auto space-y-6">
      <div className="bg-white rounded-3xl p-5 md:p-6 border border-gray-200 shadow-sm">
        <h3 className="text-xl font-bold text-gray-900 flex items-center gap-2">
          <FaListUl className="text-primary" /> {t('batch_ui.title')}
        </h3>
        <p className="text-sm text-gray-600 mt-1">{t('batch_ui.desc', { max: MAX_IDS })}</p>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={6}
          placeholder={EXAMPLE}
          className="mt-4 w-full rounded-2xl border border-gray-200 p-4 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
        />
        <div className="mt-3 flex flex-wrap gap-3">
          <button
            onClick={run}
            disabled={loading || !text.trim()}
            className="px-6 py-2.5 rounded-full bg-primary text-white font-semibold disabled:opacity-50 flex items-center gap-2"
          >
            {loading ? <FaSpinner className="animate-spin" /> : <FaListUl />} {t('batch_ui.run')}
          </button>
          <button onClick={() => setText(EXAMPLE)} className="px-5 py-2.5 rounded-full border border-gray-200 text-gray-700 font-semibold hover:bg-gray-50">
            {t('batch_ui.example')}
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 bg-red-50 text-red-700 rounded-2xl p-4 text-sm">
          <FaExclamationCircle /> {error}
        </div>
      )}

      {result && (
        <div className="bg-white rounded-3xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 p-5 border-b border-gray-100">
            <p className="font-semibold text-gray-800">{t('batch_ui.summary', { found: result.found, total: result.total })}</p>
            <button onClick={exportCsv} className="px-5 py-2 rounded-full bg-green-50 text-primary-dark font-semibold border border-green-100 flex items-center gap-2">
              <FaDownload /> {t('batch_ui.export')}
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  <th className="py-3 px-5">{t('batch_ui.th_query')}</th>
                  <th className="py-3 px-4">{t('batch_ui.th_uid')}</th>
                  <th className="py-3 px-4">{t('batch_ui.th_symbol')}</th>
                  <th className="py-3 px-4">{t('batch_ui.th_chr')}</th>
                  <th className="py-3 px-4">{t('batch_ui.th_expr')}</th>
                  <th className="py-3 px-4"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {result.rows.map((row) => (
                  <tr key={row.query} className={row.found ? 'hover:bg-primary/5' : 'bg-red-50/40 text-gray-500'}>
                    <td className="py-3 px-5 font-mono">{row.query}</td>
                    {row.found ? (
                      <>
                        <td className="py-3 px-4 font-mono">{row.uid}</td>
                        <td className="py-3 px-4 font-semibold">{row.name}</td>
                        <td className="py-3 px-4">{row.chromosome}</td>
                        <td className="py-3 px-4">{row.has_expression ? t('batch_ui.yes') : t('batch_ui.no')}</td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            onClick={() => onSelectGene({ uid: row.uid, name: row.name, description: row.description, chromosome: row.chromosome })}
                            className="text-primary font-semibold hover:underline mr-3"
                          >
                            {t('batch_ui.open')}
                          </button>
                          <a href={row.ncbi_url} target="_blank" rel="noreferrer" className="text-gray-500 hover:text-primary" aria-label="NCBI">
                            <FaExternalLinkAlt className="inline w-3 h-3" />
                          </a>
                        </td>
                      </>
                    ) : (
                      <td colSpan={5} className="py-3 px-4">
                        {row.has_expression ? t('batch_ui.expr_only') : t('batch_ui.not_found')}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
