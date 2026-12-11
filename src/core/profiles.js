// Sourced product profiles. Every limit below is taken from the product's WHO-prequalified package insert,
// linked in `source`. They are one-time allowances (WHO's controlled temperature chain), not cumulative budgets.
// Checked on 11 December 2026 against the inserts listed in WHO's "Table of vaccines prequalified for use in
// controlled temperature chain (CTC)" (August 2025). The hold fraction and auto-close threshold are Cold Tab
// policy, not product data, and are set to need a person for every excursion.

const WHO_CTC_TABLE = 'https://cdn.who.int/media/docs/default-source/immunization/supply-chain/table_vaccines_prequal_ctc.pdf';

export const REFERENCE_PROFILES = [
  {
    id: 'who-gardasil-9', name: 'Gardasil 9 (HPV vaccine), one-time allowance',
    lowC: 2, highC: 8, budgetMinutes: 96 * 60, absoluteMaxC: 40, freezeSensitive: true, freezeLimitC: 0,
    holdBelowFraction: 0.25, singleExcursionMaxMinutes: null, autoCloseMaxMinutes: 0, allowance: 'one-time',
    source: {
      kind: 'real',
      title: 'Gardasil 9 package insert (WHO prequalification, 2025), section 6.4',
      url: 'https://extranet.who.int/prequal/sites/default/files/vwa_vaccine/FVP-P-306_HPV9_1dose_Merck_PI-2025.pdf',
      quote: 'Store in a refrigerator (2 °C – 8 °C). Do not freeze. […] stable for 96 hours when stored at temperatures from 8 °C to 40 °C […] At the end of this period Gardasil 9 should be used or discarded.',
      alsoListedIn: WHO_CTC_TABLE,
    },
    notes: 'The insert also allows 72 hours at 0 °C to 2 °C. Cold Tab does not track that allowance: a reading below 2 °C is shown as an excursion, and one below 0 °C rejects.',
  },
  {
    id: 'who-menfive', name: 'MenFive (meningococcal ACYWX vaccine), one-time allowance',
    lowC: 2, highC: 8, budgetMinutes: 15 * 24 * 60, absoluteMaxC: 40, freezeSensitive: false, freezeLimitC: null,
    holdBelowFraction: 0.25, singleExcursionMaxMinutes: null, autoCloseMaxMinutes: 0, allowance: 'one-time',
    source: {
      kind: 'real',
      title: 'MenFive package insert (WHO prequalification, revised 10/2024), section 6.4',
      url: 'https://extranet.who.int/prequal/sites/default/files/vwa_vaccine/FVP-P-427_451_MenFive_SIIPL_PI-UNICEF_2025_0.pdf',
      quote: 'Store in a refrigerator (+2ºC to +8ºC). […] The vaccine is stable and can be used when exposed to +40ºC for a period of 15 days immediately prior to the reconstitution, provided the vaccine has not reached its expiry date and the vaccine vial monitor (VVM) has not reached the discard point.',
      alsoListedIn: WHO_CTC_TABLE,
    },
    notes: 'The allowance applies immediately before reconstitution. Cold Tab does not read the vaccine vial monitor or the expiry date; check both.',
  },
];
