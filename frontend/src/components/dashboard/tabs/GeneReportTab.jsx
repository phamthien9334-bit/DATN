import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { FaSpinner, FaExclamationCircle, FaExternalLinkAlt, FaCopy, FaDownload } from 'react-icons/fa';
import ExpressionPanel from '../../common/ExpressionPanel';
import { downloadCsv } from '../../common/downloadCsv';
import SectionIntro, { IntroText } from '../../common/SectionIntro';

const ENSEMBL_SPECIES = {
  'Arabidopsis thaliana': 'Arabidopsis_thaliana',
  'Oryza sativa Japonica': 'Oryza_sativa',
  'Zea mays': 'Zea_mays',
  'Glycine max': 'Glycine_max',
};

const link = 'text-primary font-semibold hover:underline';
const card = 'bg-white rounded-3xl border border-gray-200 shadow-sm p-5 md:p-6 mb-6';
const th = 'py-2.5 px-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500';

function Section({ id, title, hint, children, action }) {
  return (
    <section id={id} className={`${card} scroll-mt-32`} aria-labelledby={`${id}-title`}>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h3 id={`${id}-title`} className="text-lg font-bold text-gray-900">{title}</h3>
          {hint && <p className="mt-0.5 text-sm text-gray-500 max-w-3xl">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function Row({ label, children }) {
  return (
    <div className="grid sm:grid-cols-[200px_minmax(0,1fr)] gap-1 sm:gap-4 py-2.5 border-t border-gray-100 first:border-t-0">
      <dt className="text-sm font-semibold text-gray-500">{label}</dt>
      <dd className="text-sm text-gray-900 break-words">{children}</dd>
    </div>
  );
}

// One row per transcript. UTR is drawn thin and coding sequence thick, in
// the direction of transcription, so every gene reads 5' to 3' from the left.
function GeneStructure({ annotation, t }) {
  const { start, end, strand, transcripts } = annotation;
  const width = 1000;
  const pad = 24;
  const span = end - start + 1;
  const x = (position) => {
    const offset = (position - start) / span;
    return pad + (strand === '-' ? 1 - offset : offset) * (width - 2 * pad);
  };
  const rowHeight = 34;
  const height = transcripts.length * rowHeight + 30;
  const ticks = [0, 0.25, 0.5, 0.75, 1];

  return (
    <div className="overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-w-[640px]" role="img" aria-label={t('gene_report.structure_title')}>
        {ticks.map((tick) => {
          const px = pad + tick * (width - 2 * pad);
          const bp = Math.round(start + (strand === '-' ? 1 - tick : tick) * span);
          return (
            <g key={tick}>
              <line x1={px} x2={px} y1={18} y2={height} stroke="#e5e7eb" strokeDasharray="3 4" />
              <text x={px} y={12} textAnchor={tick === 0 ? 'start' : tick === 1 ? 'end' : 'middle'} fontSize="11" fill="#6b7280">
                {bp.toLocaleString()}
              </text>
            </g>
          );
        })}
        {transcripts.map((tx, index) => {
          const cy = 30 + index * rowHeight + rowHeight / 2 - 8;
          const xs = tx.exons.flatMap((e) => [x(e.start), x(e.end)]);
          return (
            <g key={tx.id}>
              <line x1={Math.min(...xs)} x2={Math.max(...xs)} y1={cy} y2={cy} stroke="#6b7280" strokeWidth="1.5" />
              {tx.exons.map((e) => {
                const left = Math.min(x(e.start), x(e.end));
                const w = Math.max(1.5, Math.abs(x(e.end) - x(e.start)));
                const hasCds = e.cds_start !== null;
                const cdsLeft = hasCds ? Math.min(x(e.cds_start), x(e.cds_end)) : 0;
                const cdsW = hasCds ? Math.max(1.5, Math.abs(x(e.cds_end) - x(e.cds_start))) : 0;
                return (
                  <g key={e.rank}>
                    <rect x={left} y={cy - 4} width={w} height={8} fill="#a7c4a0" />
                    {hasCds && <rect x={cdsLeft} y={cy - 8} width={cdsW} height={16} fill="#2f6b3a" />}
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>
      <div className="mt-2 flex flex-wrap gap-4 text-xs text-gray-600">
        <span className="flex items-center gap-1.5"><span className="inline-block w-4 h-3 bg-[#2f6b3a]"></span>{t('gene_report.legend_cds')}</span>
        <span className="flex items-center gap-1.5"><span className="inline-block w-4 h-2 bg-[#a7c4a0]"></span>{t('gene_report.legend_utr')}</span>
        <span>{strand === '+' ? t('gene_report.direction_plus') : t('gene_report.direction_minus')}</span>
      </div>
    </div>
  );
}

function wrapFasta(header, sequence) {
  return `>${header}\n${sequence.match(/.{1,60}/g).join('\n')}\n`;
}

export default function GeneReportTab({ gene }) {
  const { t, i18n } = useTranslation();
  const [state, setState] = useState({ status: 'loading' });
  const [copied, setCopied] = useState(false);
  const [citationCopied, setCitationCopied] = useState(false);

  useEffect(() => {
    let active = true;
    setState({ status: 'loading' });
    fetch(`/api/genes/${encodeURIComponent(gene.uid)}/report`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((data) => { if (active) setState({ status: 'ok', data }); })
      .catch(() => { if (active) setState({ status: 'error' }); });
    return () => { active = false; };
  }, [gene.uid]);

  const proteins = useMemo(
    () => (state.data?.annotation?.transcripts || []).filter((tx) => tx.protein),
    [state.data],
  );

  if (state.status === 'loading') {
    return <div className="flex items-center justify-center gap-3 py-24 text-gray-600"><FaSpinner className="animate-spin" /> {t('gene_report.loading')}</div>;
  }
  if (state.status === 'error') {
    return <div className="flex items-center gap-3 rounded-2xl bg-red-50 p-5 text-red-700"><FaExclamationCircle /> {t('gene_report.error')}</div>;
  }

  const { summary, annotation, expression } = state.data;
  const fmt = (n) => Number(n).toLocaleString(i18n.language);
  const description = annotation?.description || summary?.description || gene.description;

  const copyFasta = async () => {
    await navigator.clipboard.writeText(proteins.map((tx) => wrapFasta(tx.id, tx.protein)).join(''));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  const downloadFasta = () => {
    const blob = new Blob([proteins.map((tx) => wrapFasta(tx.id, tx.protein)).join('')], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${annotation.gene_id}_proteins.fasta`;
    a.click();
    URL.revokeObjectURL(url);
  };
  const citation = t('gene_report.cite_text', {
    gene: annotation?.gene_id || summary?.name || gene.name || gene.uid,
    date: new Date().toISOString().slice(0, 10),
    url: `${window.location.origin}/tra-cuu-gen?q=${encodeURIComponent(annotation?.gene_id || gene.uid)}`,
  });
  const copyCitation = async () => {
    await navigator.clipboard.writeText(citation);
    setCitationCopied(true);
    setTimeout(() => setCitationCopied(false), 1500);
  };
  const exportAnnotation = () => {
    const rows = [
      ...annotation.pfam.map((p) => ['Pfam', p, '']),
      ...annotation.interpro.map((i) => ['InterPro', i.id, i.short_description || '']),
      ...Object.values(annotation.go).flat().map((g) => ['GO', g.id, g.name || '']),
      ...Object.entries(annotation.orthologs).flatMap(([species, list]) => list.map((o) => [`Ortholog ${species}`, o.id, o.name || ''])),
    ];
    downloadCsv(`${annotation.gene_id}_annotation.csv`, ['type', 'id', 'name'], rows);
  };

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} transition={{ duration: 0.22 }} className="w-full">
      <Section id="gene-summary" title={t('gene_report.summary_title')} hint={<IntroText name="summary" />}>
        <dl>
          {annotation && <Row label={t('gene_report.locus_id')}><span className="font-mono font-semibold">{annotation.gene_id}</span></Row>}
          <Row label={t('gene_report.ncbi_id')}>
            <a className={link} href={`https://www.ncbi.nlm.nih.gov/gene/${summary?.uid || gene.uid}`} target="_blank" rel="noopener noreferrer">
              {summary?.uid || gene.uid} <FaExternalLinkAlt className="inline w-3 h-3" aria-hidden="true" />
            </a>
          </Row>
          <Row label={t('gene_report.symbol')}>{summary?.name || gene.name}</Row>
          <Row label={t('gene_report.description')}>{description || t('gene_report.none')}</Row>
          <Row label={t('gene_report.organism')}><em>Manihot esculenta</em> Crantz</Row>
          {annotation && (
            <>
              <Row label={t('gene_report.assembly')}>{annotation.assembly}</Row>
              <Row label={t('gene_report.location')}>
                <span className="font-mono">{t('gene_report.chromosome')} {annotation.chromosome}: {fmt(annotation.start)}..{fmt(annotation.end)}</span>, {t('gene_report.strand')} {annotation.strand}
              </Row>
              <Row label={t('gene_report.length')}>{fmt(annotation.length)} bp</Row>
              <Row label={t('gene_report.transcripts')}>{annotation.transcript_count}</Row>
            </>
          )}
          {!annotation && summary?.chromosome && <Row label={t('gene_report.chromosome')}>{summary.chromosome}</Row>}
        </dl>
        {!annotation && (
          <p className="mt-4 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
            {state.data.annotation_available ? t('gene_report.no_annotation') : t('gene_report.no_database')}
          </p>
        )}
      </Section>

      {annotation && (
        <>
          <Section id="gene-structure" title={t('gene_report.structure_title')} hint={t('gene_report.structure_hint')}>
            <GeneStructure annotation={annotation} t={t} />
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50"><tr>
                  <th className={th}>{t('gene_report.th_transcript')}</th>
                  <th className={th}>{t('gene_report.th_exons')}</th>
                  <th className={th}>{t('gene_report.th_length')}</th>
                  <th className={th}>{t('gene_report.th_cds')}</th>
                  <th className={th}>{t('gene_report.th_protein')}</th>
                </tr></thead>
                <tbody className="divide-y divide-gray-100">
                  {annotation.transcripts.map((tx) => (
                    <tr key={tx.id}>
                      <td className="py-2.5 px-3 font-mono">{tx.id.replace('.v8.1', '')}{tx.canonical && <span className="ml-2 rounded-full bg-green-100 px-2 py-0.5 text-xs font-semibold text-primary-dark">{t('gene_report.canonical')}</span>}</td>
                      <td className="py-2.5 px-3">{tx.exons.length}</td>
                      <td className="py-2.5 px-3">{fmt(tx.transcript_length)} bp</td>
                      <td className="py-2.5 px-3">{tx.cds_length ? `${fmt(tx.cds_length)} bp` : '-'}</td>
                      <td className="py-2.5 px-3">{tx.protein_length ? `${fmt(tx.protein_length)} aa` : '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>

          <Section
            id="gene-annotation"
            title={t('gene_report.annotation_title')}
            hint={t('gene_report.annotation_hint')}
            action={<button onClick={exportAnnotation} className="px-4 py-2 rounded-full bg-green-50 text-primary-dark text-sm font-semibold border border-green-100 flex items-center gap-2"><FaDownload /> {t('gene_report.export_annotation')}</button>}
          >
            <h4 className="text-sm font-bold text-gray-700 mb-2">{t('gene_report.pfam')}</h4>
            <SectionIntro name="pfam" className="mb-3 max-w-3xl" />
            {annotation.pfam.length ? (
              <div className="flex flex-wrap gap-2 mb-6">
                {annotation.pfam.map((p) => (
                  <a key={p} className="px-3 py-1 rounded-full border border-primary/30 text-sm font-mono text-primary hover:bg-green-50" href={`https://www.ebi.ac.uk/interpro/entry/pfam/${p}/`} target="_blank" rel="noopener noreferrer">{p}</a>
                ))}
              </div>
            ) : <p className="text-sm text-gray-500 mb-6">{t('gene_report.none')}</p>}

            <h4 className="text-sm font-bold text-gray-700 mb-2">{t('gene_report.interpro')}</h4>
            <SectionIntro name="interpro" className="mb-3 max-w-3xl" />
            {annotation.interpro.length ? (
              <ul className="mb-6 space-y-1.5 text-sm">
                {annotation.interpro.map((i) => (
                  <li key={i.id}>
                    <a className={`${link} font-mono`} href={`https://www.ebi.ac.uk/interpro/entry/InterPro/${i.id}/`} target="_blank" rel="noopener noreferrer">{i.id}</a>
                    <span className="ml-2 text-gray-700">{i.short_description || i.description}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-gray-500 mb-6">{t('gene_report.none')}</p>}

            <h4 className="text-sm font-bold text-gray-700 mb-2">{t('gene_report.go')}</h4>
            <SectionIntro name="go" className="mb-3 max-w-3xl" />
            {Object.keys(annotation.go).length ? (
              <div className="grid gap-4 md:grid-cols-3">
                {Object.entries(annotation.go).map(([domain, terms]) => (
                  <div key={domain} className="rounded-2xl border border-gray-100 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2">{t(`gene_report.go_${domain}`, { defaultValue: domain.replace(/_/g, ' ') })}</p>
                    <ul className="space-y-1.5 text-sm">
                      {terms.map((g) => (
                        <li key={g.id}>
                          <a className={`${link} font-mono`} href={`https://www.ebi.ac.uk/QuickGO/term/${g.id}`} target="_blank" rel="noopener noreferrer">{g.id}</a>
                          <span className="ml-2 text-gray-700">{g.name}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            ) : <p className="text-sm text-gray-500">{t('gene_report.none')}</p>}
          </Section>

          <Section id="gene-orthologs" title={t('gene_report.orthologs_title')} hint={t('gene_report.orthologs_hint')}>
            {Object.keys(annotation.orthologs).length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50"><tr>
                    <th className={th}>{t('gene_report.th_species')}</th>
                    <th className={th}>{t('gene_report.th_gene')}</th>
                    <th className={th}>{t('gene_report.th_name')}</th>
                    <th className={th}>{t('gene_report.th_type')}</th>
                    <th className={th}>{t('gene_report.th_identity')}</th>
                  </tr></thead>
                  <tbody className="divide-y divide-gray-100">
                    {Object.entries(annotation.orthologs).flatMap(([species, list]) => list.map((o) => (
                      <tr key={`${species}-${o.id}`}>
                        <td className="py-2.5 px-3 italic">{species}</td>
                        <td className="py-2.5 px-3 font-mono">
                          <a className={link} href={`https://plants.ensembl.org/${ENSEMBL_SPECIES[species]}/Gene/Summary?g=${encodeURIComponent(o.id)}`} target="_blank" rel="noopener noreferrer">{o.id}</a>
                        </td>
                        <td className="py-2.5 px-3">{o.name || '-'}</td>
                        <td className="py-2.5 px-3">{o.type ? o.type.replace('ortholog_', '').replace(/_/g, ' ') : '-'}</td>
                        <td className="py-2.5 px-3">{o.percent_identity !== null ? `${o.percent_identity.toFixed(1)}%` : '-'}</td>
                      </tr>
                    )))}
                  </tbody>
                </table>
              </div>
            ) : <p className="text-sm text-gray-500">{t('gene_report.none')}</p>}
          </Section>

          {proteins.length > 0 && (
            <Section
              id="gene-protein"
              title={t('gene_report.protein_title')}
              hint={<IntroText name="protein" />}
              action={
                <div className="flex gap-2">
                  <button onClick={copyFasta} className="px-4 py-2 rounded-full bg-gray-50 text-gray-700 text-sm font-semibold border border-gray-200 flex items-center gap-2"><FaCopy /> {copied ? t('gene_report.copied') : t('gene_report.copy')}</button>
                  <button onClick={downloadFasta} className="px-4 py-2 rounded-full bg-green-50 text-primary-dark text-sm font-semibold border border-green-100 flex items-center gap-2"><FaDownload /> FASTA</button>
                </div>
              }
            >
              <pre className="max-h-72 overflow-auto rounded-2xl bg-gray-50 p-4 text-xs leading-relaxed font-mono text-gray-800 whitespace-pre-wrap break-all">
                {proteins.map((tx) => wrapFasta(tx.id, tx.protein)).join('\n')}
              </pre>
            </Section>
          )}
        </>
      )}

      {expression && (
        <Section id="gene-expression" title={t('gene_report.expression_title')}>
          <div className="-mt-8"><ExpressionPanel result={{ status: 'ok', data: expression }} /></div>
        </Section>
      )}

      <details id="gene-cite" className={`${card} scroll-mt-32 group`}>
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
          <span className="text-lg font-bold text-gray-900">{t('gene_report.cite_title')}</span>
          <span className="text-sm font-semibold text-primary group-open:hidden">{t('gene_report.cite_show')}</span>
        </summary>
        <p className="mt-1 text-sm text-gray-500 max-w-3xl">{t('gene_report.cite_hint')}</p>
        <p className="mt-3 rounded-md bg-gray-50 p-4 text-sm leading-relaxed text-gray-800">{citation}</p>
        <button onClick={copyCitation} className="mt-3 px-4 py-2 rounded-md bg-white text-gray-700 text-sm font-semibold border border-gray-300 flex items-center gap-2"><FaCopy /> {citationCopied ? t('gene_report.copied') : t('gene_report.copy')}</button>
      </details>

      {annotation && (
        <p className="text-xs text-gray-500 leading-relaxed">
          {t('gene_report.source_note', { source: annotation.source })}{' '}
          <a className={link} href={`https://plants.ensembl.org/Manihot_esculenta/Gene/Summary?g=${annotation.gene_id}.v8.1`} target="_blank" rel="noopener noreferrer">{t('gene_report.source_link')}</a>
        </p>
      )}
    </motion.div>
  );
}
