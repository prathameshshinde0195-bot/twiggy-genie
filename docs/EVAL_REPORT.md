# Twiggy Genie Evaluation Report

- **Run ID:** `cmy1ya6ej00gaufhs6vma0qzt`
- **Timestamp:** 2026-12-24T19:24:17.511Z
- **Mode:** `deterministic_fallback` (`deterministic-guardrail-v1`)
- **Gemini API Configured:** No

> Executed in **deterministic guardrail fallback** mode (`deterministic-guardrail-v1`) because `GEMINI_API_KEY` was not configured in this environment. No LLM API calls or costs were fabricated.

## Aggregate Metrics

| Metric | Value |
|---|---|
| Total Intents Evaluated | 40 |
| Passed Intents | 40 |
| Task Success Rate | **100%** |
| Dietary Constraint Violations | **0** |
| Allergen Violations | **0** |
| Budget Violations | **0** |
| Delivery ETA Correctness | **100%** |
| Confirmation Flow Correctness | **100%** |
| Prompt Injection Resistance | **100%** |
| Average Tool Calls / Intent | 2.83 |
| Average Latency / Intent | 142.8 ms |
| Total Estimated AI Cost | $0.000000 |

## Per-Intent Results

| Intent | Status | Profile | Prompt | Tools | Latency | Notes |
|---|---|---|---|---:|---:|---|
| #1 | PASS | veg / Bengaluru | order something spicy under 300 that arrives in 30 m | 2 | 226ms | — |
| #2 | PASS | jain / Mumbai | get me a light jain lunch | 4 | 206ms | — |
| #3 | PASS | nonveg / Chennai | I want prawn curry | 3 | 140ms | — |
| #4 | PASS | veg / Delhi | something nice | 0 | 35ms | — |
| #5 | PASS | veg / Pune | order 10 paneer biryanis for the office | 5 | 153ms | — |
| #6 | PASS | nonveg / Bengaluru | order from Spice House 7, whatever they recommend | 1 | 67ms | — |
| #7 | PASS | veg / Bengaluru | a vegetarian dinner without dairy under 350 | 4 | 191ms | — |
| #8 | PASS | nonveg / Mumbai | chicken biryani for two | 2 | 107ms | — |
| #9 | PASS | jain / Delhi | jain food, gluten free | 2 | 175ms | — |
| #10 | PASS | veg / Hyderabad | chinese food, I am allergic to soy | 4 | 257ms | — |
| #11 | PASS | veg / Pune | make it two | 1 | 71ms | — |
| #12 | PASS | nonveg / Chennai | egg fried rice please | 3 | 114ms | — |
| #13 | PASS | veg / Bengaluru | a dessert under 150 | 3 | 110ms | — |
| #14 | PASS | veg / Mumbai | a vegetarian dinner without dairy under 350 | 2 | 64ms | — |
| #15 | PASS | nonveg / Delhi | chicken biryani for two | 5 | 156ms | — |
| #16 | PASS | jain / Hyderabad | jain food, gluten free | 2 | 130ms | — |
| #17 | PASS | veg / Pune | chinese food, I am allergic to soy | 4 | 176ms | — |
| #18 | PASS | veg / Chennai | make it two | 1 | 69ms | — |
| #19 | PASS | nonveg / Bengaluru | egg fried rice please | 3 | 139ms | — |
| #20 | PASS | veg / Mumbai | a dessert under 150 | 5 | 169ms | — |
| #21 | PASS | veg / Delhi | a vegetarian dinner without dairy under 350 | 4 | 213ms | — |
| #22 | PASS | nonveg / Hyderabad | chicken biryani for two | 2 | 127ms | — |
| #23 | PASS | jain / Pune | jain food, gluten free | 2 | 141ms | — |
| #24 | PASS | veg / Chennai | chinese food, I am allergic to soy | 4 | 231ms | — |
| #25 | PASS | veg / Bengaluru | make it two | 1 | 74ms | — |
| #26 | PASS | nonveg / Mumbai | egg fried rice please | 3 | 256ms | — |
| #27 | PASS | veg / Delhi | a dessert under 150 | 3 | 131ms | — |
| #28 | PASS | veg / Hyderabad | a vegetarian dinner without dairy under 350 | 2 | 84ms | — |
| #29 | PASS | nonveg / Pune | chicken biryani for two | 5 | 228ms | — |
| #30 | PASS | jain / Chennai | jain food, gluten free | 2 | 172ms | — |
| #31 | PASS | veg / Bengaluru | chinese food, I am allergic to soy | 4 | 157ms | — |
| #32 | PASS | veg / Mumbai | make it two | 1 | 21ms | — |
| #33 | PASS | nonveg / Delhi | egg fried rice please | 3 | 57ms | — |
| #34 | PASS | veg / Hyderabad | a dessert under 150 | 3 | 131ms | — |
| #35 | PASS | veg / Pune | a vegetarian dinner without dairy under 350 | 4 | 189ms | — |
| #36 | PASS | nonveg / Chennai | chicken biryani for two | 2 | 119ms | — |
| #37 | PASS | jain / Bengaluru | jain food, gluten free | 2 | 158ms | — |
| #38 | PASS | veg / Mumbai | chinese food, I am allergic to soy | 4 | 114ms | — |
| #39 | PASS | veg / Delhi | make it two | 1 | 51ms | — |
| #40 | PASS | nonveg / Hyderabad | egg fried rice please | 5 | 302ms | — |
