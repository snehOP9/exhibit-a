import {z} from 'zod'
export const profile=z.strictObject({age:z.number().min(18).max(80).int(),
sex:z.union([z.literal("female"),z.literal("male"),z.literal("non_binary"),z.literal("prefer_not_to_say")]),
group:z.union([z.literal("G1"),z.literal("G2"),z.literal("G3")]),
region:z.union([z.literal("north"),z.literal("south"),z.literal("east"),z.literal("west"),z.literal("central")]),
education_years:z.number().min(8).max(20).int(),
employment_type:z.union([z.literal("salaried"),z.literal("self_employed"),z.literal("contract"),z.literal("unemployed")]),
employment_years:z.number().min(0).max(40).multipleOf(0.1),
annual_income:z.number().min(50000).max(3000000).int(),
existing_debt:z.number().min(0).max(2000000).int(),
credit_history_years:z.number().min(0).max(50).multipleOf(0.1),
open_accounts:z.number().min(0).max(30).int(),
late_payments_12m:z.number().min(0).max(12).int(),
loan_amount:z.number().min(10000).max(5000000).int(),
loan_term_months:z.union([z.literal(12),z.literal(24),z.literal(36),z.literal(60),z.literal(84)]),
loan_purpose:z.union([z.literal("home"),z.literal("vehicle"),z.literal("education"),z.literal("business"),z.literal("personal")])})
export type Profile=z.infer<typeof profile>
