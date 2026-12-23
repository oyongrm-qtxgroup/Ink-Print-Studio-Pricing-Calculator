# Needs you

- [ ] 2026-12-23 Before reusing an old Claude cloud session for this app, start a new one from `main` instead: the old session branches were deleted after merging.
- [x] 2026-12-23 (trial approved) Easier add-product design: share the trial, then bring the comments back. Nothing is built until it is approved.
- [x] 2026-12-23 (yes, keep it) Easier add-product design: should a half-finished product be kept when the app closes? Today it is lost. It was taken out of the design together with the redrawn start screen.
- [x] 2026-12-23 (approved) Approve the design document: docs/plans/2026-12-23-easier-add-product-design.md. The build plan comes after that.
- [ ] 2026-12-23 For Session 3 of the easier add-product work: an empty Supabase test project (or Docker) so the full test in `e2e/app.spec.ts` can run. It creates its own account, so it can never use the real project. Without it, that test stays unrun; the same peso checks run on a faked database.
- [x] 2026-12-23 Build plan for the easier add-product work: accepted by the owner, who started Session 2 with /next-session.
- [x] 2026-12-23 (uploaded as one commit, branch three-step-product-editor) Easier add-product, approve the upload: the finished work is only on this PC, on the branch `easier-add-product`. It goes up as one combined commit, because the repository is public. Session 3 asks before it uploads or publishes.
- [ ] 2026-12-23 Saved products with a printed part whose paper has no sheet size show a cost that is too low (from before this work). When such a product is opened for editing, the app now asks for another paper before it saves. Session 3 can count them on the real data, read only, if you say yes.
- [x] 2026-12-23 (yes, ask first) On a laptop, leaving a changed saved product by the side menu does not ask first, as Back does. Opening it again from its own page starts from the saved copy, so the changes are gone. Should the side menu ask too?
- [ ] 2026-12-23 Easier add-product is live but was not tried on a real Android phone: camera, gallery, the phone Back with a sheet open, closing the app mid-product and continuing, and Back, scroll, Back on step 3. The app must not close by itself.
- [ ] 2026-12-23 Count the shop data (products, materials, photos, products whose paper has no sheet size) with the Supabase account that owns the project. The sign-ins on this PC cannot see it.
