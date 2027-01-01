import { useTranslation } from 'react-i18next';

// Published work behind a method or database, shown after its explanation.
const REFERENCES = {
  blast: 'https://doi.org/10.1016/S0022-2836(05)80360-2',
  pfam: 'https://doi.org/10.1093/nar/gkaa913',
  interpro: 'https://doi.org/10.1093/nar/gkac993',
  go: 'https://doi.org/10.1038/75556',
  alphafold: 'https://doi.org/10.1038/s41586-021-03819-2',
};

/** Text of intro.<name>, followed by its reference when there is one. Use inside a paragraph. */
export function IntroText({ name, source = name }) {
  const { t } = useTranslation();
  return (
    <>
      {t(`intro.${name}`)}
      {REFERENCES[source] && (
        <>
          {' '}
          <a href={REFERENCES[source]} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline">
            {t(`intro.refs.${source}`)}
          </a>
        </>
      )}
    </>
  );
}

/** Plain-language paragraph saying what a section is and what it is for. */
export default function SectionIntro({ name, source, className = 'mb-4' }) {
  return (
    <p className={`text-sm font-normal leading-relaxed text-gray-600 ${className}`}>
      <IntroText name={name} source={source} />
    </p>
  );
}
