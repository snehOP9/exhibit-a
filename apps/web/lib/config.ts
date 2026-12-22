export const fields=[
  {
    "name": "age",
    "label": "Age",
    "labels": {
      "en": "Age",
      "hi": "आयु"
    },
    "type": "int",
    "unit": "years",
    "min": 18,
    "max": 80,
    "step": 1,
    "default": 38,
    "categories": [],
    "class": "sensitive",
    "immutable": true,
    "sensitive": true,
    "sensitive_kind": "age_band",
    "realistic_percentile_low": 5,
    "realistic_percentile_high": 95,
    "help_text": "Used for the age band and the fairness audit. Cannot be changed on appeal.",
    "tooltip_text": "Used for the age band and the fairness audit. Cannot be changed on appeal.",
    "tooltip_key": "age_help"
  },
  {
    "name": "sex",
    "label": "Sex",
    "labels": {
      "en": "Sex",
      "hi": "लिंग"
    },
    "type": "categorical",
    "unit": "none",
    "min": null,
    "max": null,
    "step": null,
    "default": "female",
    "categories": [
      "female",
      "male",
      "non_binary",
      "prefer_not_to_say"
    ],
    "class": "sensitive",
    "immutable": true,
    "sensitive": true,
    "sensitive_kind": "sex",
    "realistic_percentile_low": 5,
    "realistic_percentile_high": 95,
    "help_text": "Used for the fairness audit. Cannot be changed on appeal.",
    "tooltip_text": "Used for the fairness audit. Cannot be changed on appeal.",
    "tooltip_key": "sex_help"
  },
  {
    "name": "group",
    "label": "Synthetic group",
    "labels": {
      "en": "Synthetic group",
      "hi": "कृत्रिम समूह"
    },
    "type": "categorical",
    "unit": "none",
    "min": null,
    "max": null,
    "step": null,
    "default": "G1",
    "categories": [
      "G1",
      "G2",
      "G3"
    ],
    "class": "sensitive",
    "immutable": true,
    "sensitive": true,
    "sensitive_kind": "group",
    "realistic_percentile_low": 5,
    "realistic_percentile_high": 95,
    "help_text": "Synthetic group label used for the fairness audit. Does not represent any real group.",
    "tooltip_text": "Synthetic group label used for the fairness audit. Does not represent any real group.",
    "tooltip_key": "group_help"
  },
  {
    "name": "region",
    "label": "Region",
    "labels": {
      "en": "Region",
      "hi": "क्षेत्र"
    },
    "type": "categorical",
    "unit": "none",
    "min": null,
    "max": null,
    "step": null,
    "default": "south",
    "categories": [
      "north",
      "south",
      "east",
      "west",
      "central"
    ],
    "class": "immutable",
    "immutable": true,
    "sensitive": false,
    "sensitive_kind": null,
    "realistic_percentile_low": 5,
    "realistic_percentile_high": 95,
    "help_text": "Region cannot be changed on appeal. Region can act as a proxy for other attributes, which the Expert Witness checks.",
    "tooltip_text": "Region cannot be changed on appeal. Region can act as a proxy for other attributes, which the Expert Witness checks.",
    "tooltip_key": "region_help"
  },
  {
    "name": "education_years",
    "label": "Education",
    "labels": {
      "en": "Education",
      "hi": "शिक्षा"
    },
    "type": "int",
    "unit": "years",
    "min": 8,
    "max": 20,
    "step": 1,
    "default": 14,
    "categories": [],
    "class": "actionable",
    "immutable": false,
    "sensitive": false,
    "sensitive_kind": null,
    "realistic_percentile_low": 5,
    "realistic_percentile_high": 95,
    "help_text": "Years of formal education completed.",
    "tooltip_text": "Years of formal education completed.",
    "tooltip_key": "education_years_help"
  },
  {
    "name": "employment_type",
    "label": "Employment type",
    "labels": {
      "en": "Employment type",
      "hi": "रोज़गार का प्रकार"
    },
    "type": "categorical",
    "unit": "none",
    "min": null,
    "max": null,
    "step": null,
    "default": "salaried",
    "categories": [
      "salaried",
      "self_employed",
      "contract",
      "unemployed"
    ],
    "class": "actionable",
    "immutable": false,
    "sensitive": false,
    "sensitive_kind": null,
    "realistic_percentile_low": 5,
    "realistic_percentile_high": 95,
    "help_text": "Choose the main source of work.",
    "tooltip_text": "Choose the main source of work.",
    "tooltip_key": "employment_type_help"
  },
  {
    "name": "employment_years",
    "label": "Employment duration",
    "labels": {
      "en": "Employment duration",
      "hi": "रोज़गार की अवधि"
    },
    "type": "float",
    "unit": "years",
    "min": 0,
    "max": 40,
    "step": 0.5,
    "default": 5,
    "categories": [],
    "class": "actionable",
    "immutable": false,
    "sensitive": false,
    "sensitive_kind": null,
    "realistic_percentile_low": 5,
    "realistic_percentile_high": 95,
    "help_text": "Enter years in work since age 18, or zero if unemployed.",
    "tooltip_text": "Enter years in work since age 18, or zero if unemployed.",
    "tooltip_key": "employment_years_help"
  },
  {
    "name": "annual_income",
    "label": "Annual income",
    "labels": {
      "en": "Annual income",
      "hi": "वार्षिक आय"
    },
    "type": "int",
    "unit": "INR",
    "min": 50000,
    "max": 3000000,
    "step": 5000,
    "default": 600000,
    "categories": [],
    "class": "actionable",
    "immutable": false,
    "sensitive": false,
    "sensitive_kind": null,
    "realistic_percentile_low": 5,
    "realistic_percentile_high": 95,
    "help_text": "Total income for one year.",
    "tooltip_text": "Total income for one year.",
    "tooltip_key": "annual_income_help"
  },
  {
    "name": "existing_debt",
    "label": "Existing debt",
    "labels": {
      "en": "Existing debt",
      "hi": "मौजूदा कर्ज़"
    },
    "type": "int",
    "unit": "INR",
    "min": 0,
    "max": 2000000,
    "step": 5000,
    "default": 180000,
    "categories": [],
    "class": "actionable",
    "immutable": false,
    "sensitive": false,
    "sensitive_kind": null,
    "realistic_percentile_low": 5,
    "realistic_percentile_high": 95,
    "help_text": "Outstanding balance before this loan.",
    "tooltip_text": "Outstanding balance before this loan.",
    "tooltip_key": "existing_debt_help"
  },
  {
    "name": "credit_history_years",
    "label": "Credit history",
    "labels": {
      "en": "Credit history",
      "hi": "ऋण इतिहास"
    },
    "type": "float",
    "unit": "years",
    "min": 0,
    "max": 50,
    "step": 0.5,
    "default": 6,
    "categories": [],
    "class": "actionable",
    "immutable": false,
    "sensitive": false,
    "sensitive_kind": null,
    "realistic_percentile_low": 5,
    "realistic_percentile_high": 95,
    "help_text": "Years of credit history since age 18.",
    "tooltip_text": "Years of credit history since age 18.",
    "tooltip_key": "credit_history_years_help"
  },
  {
    "name": "open_accounts",
    "label": "Open accounts",
    "labels": {
      "en": "Open accounts",
      "hi": "सक्रिय खाते"
    },
    "type": "int",
    "unit": "count",
    "min": 0,
    "max": 30,
    "step": 1,
    "default": 3,
    "categories": [],
    "class": "actionable",
    "immutable": false,
    "sensitive": false,
    "sensitive_kind": null,
    "realistic_percentile_low": 5,
    "realistic_percentile_high": 95,
    "help_text": "Number of active credit accounts.",
    "tooltip_text": "Number of active credit accounts.",
    "tooltip_key": "open_accounts_help"
  },
  {
    "name": "late_payments_12m",
    "label": "Late payments",
    "labels": {
      "en": "Late payments",
      "hi": "देर से भुगतान"
    },
    "type": "int",
    "unit": "count",
    "min": 0,
    "max": 12,
    "step": 1,
    "default": 0,
    "categories": [],
    "class": "actionable",
    "immutable": false,
    "sensitive": false,
    "sensitive_kind": null,
    "realistic_percentile_low": 5,
    "realistic_percentile_high": 95,
    "help_text": "Payments missed in the last 12 months.",
    "tooltip_text": "Payments missed in the last 12 months.",
    "tooltip_key": "late_payments_12m_help"
  },
  {
    "name": "loan_amount",
    "label": "Loan amount",
    "labels": {
      "en": "Loan amount",
      "hi": "ऋण राशि"
    },
    "type": "int",
    "unit": "INR",
    "min": 10000,
    "max": 5000000,
    "step": 10000,
    "default": 1200000,
    "categories": [],
    "class": "actionable",
    "immutable": false,
    "sensitive": false,
    "sensitive_kind": null,
    "realistic_percentile_low": 5,
    "realistic_percentile_high": 95,
    "help_text": "Amount requested in rupees.",
    "tooltip_text": "Amount requested in rupees.",
    "tooltip_key": "loan_amount_help"
  },
  {
    "name": "loan_term_months",
    "label": "Loan term",
    "labels": {
      "en": "Loan term",
      "hi": "ऋण अवधि"
    },
    "type": "categorical",
    "unit": "months",
    "min": null,
    "max": null,
    "step": null,
    "default": 36,
    "categories": [
      12,
      24,
      36,
      60,
      84
    ],
    "class": "actionable",
    "immutable": false,
    "sensitive": false,
    "sensitive_kind": null,
    "realistic_percentile_low": 5,
    "realistic_percentile_high": 95,
    "help_text": "Time to repay the loan.",
    "tooltip_text": "Time to repay the loan.",
    "tooltip_key": "loan_term_months_help"
  },
  {
    "name": "loan_purpose",
    "label": "Loan purpose",
    "labels": {
      "en": "Loan purpose",
      "hi": "ऋण का उद्देश्य"
    },
    "type": "categorical",
    "unit": "none",
    "min": null,
    "max": null,
    "step": null,
    "default": "vehicle",
    "categories": [
      "home",
      "vehicle",
      "education",
      "business",
      "personal"
    ],
    "class": "actionable",
    "immutable": false,
    "sensitive": false,
    "sensitive_kind": null,
    "realistic_percentile_low": 5,
    "realistic_percentile_high": 95,
    "help_text": "Choose the intended use of the loan.",
    "tooltip_text": "Choose the intended use of the loan.",
    "tooltip_key": "loan_purpose_help"
  }
]
export const rules={
  "version": "1.0",
  "rules": [
    {
      "id": "V1",
      "when": "S",
      "reason": "critical_stage_failed",
      "verdict": "INCONCLUSIVE"
    },
    {
      "id": "V2",
      "when": "F",
      "reason": "decision_depends_on_sensitive_attribute",
      "verdict": "OVERTURNED"
    },
    {
      "id": "V3",
      "when": "U",
      "reason": "prediction_uncertain",
      "verdict": "INCONCLUSIVE"
    },
    {
      "id": "V4",
      "when": "MD",
      "reason": "material_gap_with_low_credibility_attribution",
      "verdict": "INCONCLUSIVE"
    },
    {
      "id": "V5",
      "when": "M",
      "reason": "material_fairness_gap",
      "verdict": "OVERTURNED"
    },
    {
      "id": "V6",
      "when": "ED",
      "reason": "audit_and_attribution_unavailable",
      "verdict": "INCONCLUSIVE"
    },
    {
      "id": "V7",
      "when": "E",
      "reason": "fairness_audit_unavailable",
      "verdict": "INCONCLUSIVE"
    },
    {
      "id": "V8",
      "when": "D",
      "reason": "attribution_low_credibility",
      "verdict": "INCONCLUSIVE"
    },
    {
      "id": "V9",
      "when": "",
      "reason": "no_rule_fired",
      "verdict": "UPHELD"
    }
  ],
  "meaning": {
    "UPHELD": "The ruling survives this examination. No sensitive attribute changes it, no material fairness gap was found, and the explanation is credible.",
    "OVERTURNED": "This ruling fails examination. It depends on a sensitive attribute or shows a material fairness gap. This is a finding about the model, not a decision about the applicant.",
    "INCONCLUSIVE": "The examination cannot reach a reliable answer. See the reasons for what is missing or unstable."
  },
  "high": 0.7,
  "moderate": 0.5,
  "minimum": 50,
  "material": 0.1,
  "ratio": 0.8,
  "k": 400,
  "resamples": 500,
  "sensitivity": 0.05,
  "agreement_version": 1
}
export const limits={"loan":10,"combined":15,"start":18,"unemployed":100000,"accounts":2,"extra":3}
export const generator={"seed":42,"n_rows":60000,"target":0.38,"group":[0.45,0.35,0.2],"region":[0.22,0.2,0.18,0.22,0.18],"delta":0.5,"beta":{"intercept":0.2,"income":1,"debt":1.5,"late":0.35,"amount":0.9,"hist":0.05,"emp":0.04,"edu":0.05,"term":0.05}}
