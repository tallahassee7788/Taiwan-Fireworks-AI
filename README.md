# Taiwan Fireworks AI V1.0

Independent static website. Deploy main / root using GitHub Pages. GPS requires HTTPS and permission. Firework dimensions and platform coordinates are illustrative until verified. No dependency on Taiwan-FireCloud-AI.

## CWA station observations (V1.7.8)
Four observations: 466900, CAAK50, C0AJ30, C0AK30. The existing 10-minute acceptance schedule retrieves O-A0001-001 and O-A0003-001 using repository Actions secret `CWA_API_KEY`. It publishes only normalized station records in data/cwa-stations.json; the public page never receives the secret. Browser refresh loads the cached snapshot and rejects observations older than 60 minutes. The eight-direction smoke advice remains model-based, separately labeled. If the Actions secret is missing, add it in Settings → Secrets and variables → Actions.
