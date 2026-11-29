# Measured photo scans

One real scan per model, same three test photos (`e2e/fixtures`: cover, one
inside page, the binding; resized in the browser to 1280×960), same library
(two A3 papers, wire-o and hanger, backing board, sleeve) and one saved
template ("Wall calendar A3"). Effort `medium`. Run with `e2e/real-scan.spec.ts`
against the live app on 29 Nov 2026. Cost uses Claude API list prices.

The accuracy checklist has 9 checks: calendar recognised, cover 1 sheet, 12–13
inside sheets, full color, 1 side, wire-o from the library, cover paper
suggested, template matched, no ink/labor/printer listed as a part.

| Model | Input tokens | Output tokens | Cost (USD) | Time | Accuracy |
| --- | ---: | ---: | ---: | ---: | :---: |
| claude-opus-5-5 | 7,200 | 611 | 0.0410 | 11.0 s | 9/9 |
| claude-sonnet-5-5 | 7,200 | 412 | 0.0185 | 6.0 s | 9/9 |
| claude-haiku-5-5 | 7,200 | 1,267 | 0.0014 | 8.8 s | 8/9 (copied "[binding]" into the name; fixed below) |
| claude-haiku-5-5 (after fix) | 7,205 | 1,121 | 0.0013 | 9.4 s | 8/9 (said the cover is printed on both sides) |
| claude-sonnet-5-5 (after fix, final) | 7,205 | 412 | 0.0185 | 7.3 s | 9/9 |

**Chosen: `claude-sonnet-5-5`.** It matched Opus 5.5 on every check at under
half the cost and was the fastest. Haiku 5.5 is about 14× cheaper still but
made a small mistake on each run (a dropped item name, then "both sides" for a
cover photographed only from the front). One scan per model on test photos is a
small sample: the review screen marks every AI value so she can correct it, and
the model can be changed with `ANTHROPIC_MODEL` in Vercel.
