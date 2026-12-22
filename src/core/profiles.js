// Sourced product profiles. Every limit is taken from the product's own label, linked in `source`.
// The two WHO profiles are one-time allowances (WHO's controlled temperature chain). Checked on 11 December 2026 against the inserts listed in WHO's "Table of vaccines prequalified for use in
// controlled temperature chain (CTC)" (August 2025). The hold fraction and auto-close threshold are Cold Tab
// policy, not product data, and are set to need a person for every excursion.

const WHO_CTC_TABLE = 'https://cdn.who.int/media/docs/default-source/immunization/supply-chain/table_vaccines_prequal_ctc.pdf';

// The three US profiles are cumulative: their labels limit the total time out of the refrigerator, over every
// excursion. They set no limit on one excursion and none on the mean kinetic temperature, so neither rule is used.
// Checked on 22 December 2026.
const US_LABEL = {
  lowC: 2, highC: 8, absoluteMaxC: 25, freezeSensitive: true, freezeLimitC: 0,
  holdBelowFraction: 0.25, singleExcursionMaxMinutes: null, autoCloseMaxMinutes: 0, allowance: 'cumulative', useMkt: false,
};
const COLD_SIDE = 'The label also allows 72 hours in total at 0 °C to 2 °C. Cold Tab does not track that allowance: a reading below 2 °C is shown as an excursion, and one below 0 °C rejects.';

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
  {
    ...US_LABEL, id: 'us-gardasil-9', name: 'Gardasil 9 (US label), cumulative limit', budgetMinutes: 72 * 60,
    source: {
      kind: 'real', title: 'Gardasil 9 US prescribing information (revised 03/2025), section 16',
      url: 'https://www.merck.com/product/usa/pi_circulars/g/gardasil_9/gardasil_9_pi.pdf',
      quote: 'total (cumulative multiple excursion) time out of refrigeration […] does not exceed 72 hours',
    },
    notes: COLD_SIDE,
  },
  {
    ...US_LABEL, id: 'us-prevnar-20', name: 'Prevnar 20 (US label), cumulative limit', budgetMinutes: 96 * 60,
    source: {
      kind: 'real', title: 'Prevnar 20 US prescribing information, section 16',
      url: 'https://www.pfizermedical.com/prevnar-20/storage-handling',
    },
    notes: COLD_SIDE,
  },
  {
    ...US_LABEL, id: 'us-comirnaty-syringe', name: 'Comirnaty prefilled syringe (US label), total limit', budgetMinutes: 12 * 60,
    source: {
      kind: 'real', title: 'Comirnaty US prescribing information (revised 8/2026), section 16',
      url: 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=48c86164-de07-4041-b9dc-f2b5744714e5',
    },
    notes: 'For prefilled syringes, which must not be frozen. Cold Tab does not track the expiry date.',
  },
];
