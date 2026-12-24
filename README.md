# PaadhamCare platform

DFU risk stratification for the Padham Paadhukappom Thittam programme.
Next.js (Vercel) + Supabase (database, auth, private photo storage) + Python/ONNX wound-analysis service.

## Setup

1. **Supabase**: create a project, run `supabase/migrations/0001_init.sql` in the SQL editor.
   - Authentication → Users → add yourself, then run the bootstrap SQL at the bottom of the migration to make yourself admin.
   - Invite emails use Supabase's default template (editing templates needs custom SMTP). Invites land on `/auth/set-password`. Optional, with custom SMTP: Email Templates → Invite user, link
     `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite&next=/auth/set-password`
   - Authentication → URL Configuration: set Site URL to your Vercel URL.
2. **CNN → ONNX**: run `scripts/convert_to_onnx.py` in the Colab where you trained. Copy `stage1.onnx` and `stage2.onnx` to `inference/models/`. Confirm `PREPROCESS` and the tissue class order (see script output).
3. **Inference service**: deploy `inference/` (Dockerfile) to Cloud Run or Render. Set `INFERENCE_API_KEY`, `PREPROCESS`, `MODEL_VERSION`.
4. **Vercel**: import this repo, root directory `web`. Set env vars from `web/.env.example`. Add `web/public/icons/icon-192.png` and `icon-512.png`.

## Notes
- All clinical thresholds are in `web/src/lib/config.ts` and are placeholders pending validation.
- Scoring uses risk points: improving 0, stable 1, worsening 2; composite 0-8; 0-2 Low (Responder), 3-5 Moderate (Slow responder), 6-8 High (Non-responder).
- The CNN output is a suggestion; saving requires clinician review, and corrections are stored next to the model's values.
- Decision support only. Check CDSCO software-as-medical-device, ethics approval and DPDP Act obligations before multi-hospital use.

## Study protocol (ICMR STS2025-14536)
The data model follows the protocol: NLR, hsCRP, HbA1c (not at Week 6), wound-fluid PDGF, Saint Elian, wound area (cm2, from an on-photo scale), CNN-assisted tissue composition with clinician-corrected outlines, and clinician-recorded outcomes.
- Run `supabase/migrations/0002_mask_path.sql` and `0003_protocol_biomarkers.sql` in the Supabase SQL editor.
- LBRS meaningful-change thresholds are intentionally unset in `web/src/lib/config.ts` (protocol 21.3 requires justification per marker). Until set, only % changes are shown.
- The app gives no treatment recommendations (protocol 21.6).
