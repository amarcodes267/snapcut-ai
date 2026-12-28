# SnapCut AI — B2B Public API Examples

Base endpoint:

```
POST https://YOUR_N8N_INSTANCE.app.n8n.cloud/webhook/v1/remove-bg
```

Authenticate with an active **Pro Monthly** API key created under **Dashboard → API Keys**:

```
x-api-key: sc_live_your_api_key_here
x-idempotency-key: req_2026_0001   # optional
```

Supported inputs: direct HTTPS URLs (no redirects, no localhost/private IPs) pointing to `JPG`, `PNG`, or `WEBP` images (max **10 MB**, max **5000×5000 px**). Default rate limit: **30 req/min** per key.

## cURL

```bash
curl -X POST "https://YOUR_N8N_INSTANCE.app.n8n.cloud/webhook/v1/remove-bg" \
  -H "Content-Type: application/json" \
  -H "x-api-key: sc_live_your_api_key_here" \
  -H "x-idempotency-key: req_2026_0001" \
  -d '{
    "image_url": "https://res.cloudinary.com/demo/image/upload/sample.jpg",
    "output_format": "png"
  }'
```

## Success Response (`200 OK`)

```json
{
  "success": true,
  "upload_id": "a4e8c9d2-1234-4f6a-9876-0123456789ab",
  "result_url": "https://res.cloudinary.com/your-cloud/image/upload/v1/snapcut-temp/outputs/a4e8c9d2.png",
  "processing_time_ms": 2410,
  "ai_provider": "cloudinary_ai",
  "credits_remaining": null,
  "unlimited": true,
  "expires_at": "2026-12-23T14:30:00.000Z"
}
```

## Node.js (Axios)

```js
import axios from 'axios';

const { data } = await axios.post(
  process.env.SNAPCUT_API_URL,
  {
    image_url: 'https://example.com/sneaker.jpg',
    output_format: 'png',
  },
  {
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': process.env.SNAPCUT_API_KEY,
    },
  },
);

console.log(data.result_url);
```

## Python

```python
import os
import requests

res = requests.post(
    os.environ["SNAPCUT_API_URL"],
    headers={"x-api-key": os.environ["SNAPCUT_API_KEY"]},
    json={"image_url": "https://example.com/sneaker.jpg", "output_format": "png"},
    timeout=45,
)
res.raise_for_status()
print(res.json()["result_url"])
```

## Go

```go
payload := bytes.NewBufferString(`{"image_url":"https://example.com/sneaker.jpg","output_format":"png"}`)
req, _ := http.NewRequest("POST", os.Getenv("SNAPCUT_API_URL"), payload)
req.Header.Set("Content-Type", "application/json")
req.Header.Set("x-api-key", os.Getenv("SNAPCUT_API_KEY"))

resp, err := http.DefaultClient.Do(req)
```
