# The feed

A transport system such as CargoFlow can send readings and handover times to Cold Tab over HTTPS.

## Set it up

1. In Jira, open **Settings → Apps → Cold Tab settings** (Jira admins only).
2. Under "Feed from a transport system", copy the address.
3. Create a secret and copy it. It is shown once.
4. Choose the project in which the feed should open deviation tickets.

## The call

`POST` to the address, with the secret in a header:

```
X-ColdTab-Secret: <the secret>
Content-Type: application/json
```

`Authorization: Bearer <the secret>` is accepted as well.

### Body

| Field | Required | Meaning |
| --- | --- | --- |
| `shipmentId` | Yes | The shipment's id. Letters, digits, dots, dashes and underscores |
| `batchId` | Yes | A batch that already exists in Cold Tab |
| `legs` | No | Handover times: `[{ "name", "custodian", "start", "end" }]`, times in ISO 8601. Legs must not overlap |
| `readings` | No | `[{ "t": "2026-12-01T08:20:00Z", "c": 8.4 }]`, in °C |
| `epcis` | No | A GS1 EPCIS 2.0 document. Used for readings and legs when the two fields above are absent |
| `issueKey` | No | Add the data to this ticket instead of opening one |
| `origin`, `destination` | No | Free text, kept with the shipment |

Example:

```json
{
  "shipmentId": "CF-2026-SG01",
  "batchId": "LOT-2291",
  "legs": [
    { "name": "Road to airport", "custodian": "Carrier A", "start": "2026-12-01T00:00:00Z", "end": "2026-12-01T08:00:00Z" },
    { "name": "Airport handover", "custodian": "Airport handler", "start": "2026-12-01T08:00:00Z", "end": "2026-12-01T12:00:00Z" }
  ],
  "readings": [
    { "t": "2026-12-01T08:10:00Z", "c": 6.6 },
    { "t": "2026-12-01T08:20:00Z", "c": 8.0 },
    { "t": "2026-12-01T08:30:00Z", "c": 9.4 }
  ]
}
```

## What happens

1. The shipment's legs are saved. Custody is re-split on every assessed file of that shipment.
2. If the readings stay in range and have no gaps, nothing is added to the tab.
3. Otherwise the app opens a deviation ticket for that batch and shipment (or reuses the one it opened before), assesses the readings and comments the verdict.
4. Sending the same readings again changes nothing.

## Answers

The answers are fixed, so no stored data can leave through this address.

| Status | Body | Meaning |
| --- | --- | --- |
| 200 | `{"status":"accepted"}` | Saved, and assessed if there were readings out of range |
| 200 | `{"status":"in-range"}` | No excursion; nothing added to the tab |
| 400 | `{"error":"bad-request"}` | The body is not valid JSON, an id/leg/reading is invalid, or the batch is a split parent |
| 413 | `{"error":"too-large"}` | Body exceeds 512 KiB (524,288 bytes) |
| 429 | `{"error":"rate-limited"}` | More than 60 requests in the current minute; back off |
| 401 | `{"error":"unauthorized"}` | The secret is missing or wrong, or no secret has been created |
| 404 | `{"error":"unknown-batch"}` | The batch does not exist in Cold Tab |
| 409 | `{"error":"not-configured"}` | No project is chosen for feed tickets and no `issueKey` was sent |
| 500 | `{"error":"internal"}` | Something failed on our side; see the app logs |

## EPCIS documents

CargoFlow publishes each shipment as an EPCIS 2.0 document. Its sensor events hold the lowest, mean and highest temperature for each reporting period. They do not hold raw readings.

Cold Tab reads such a document in this way:

- Each reporting period becomes one reading, at the period's end time, with the **highest** temperature across all probes. This is the cautious choice for warm time.
- The **lowest** value seen anywhere is kept for the freeze rule.
- Only Celsius (`uom: "CEL"`) is accepted.
- Legs are built between consecutive custody events (`shipping`, `departing`, `transporting`, `arriving`, `receiving`, `accepting`, `loading`, `unloading`).
- EPCIS has no standard field for the carrier in possession. Cold Tab reads it from `coldtab:custodian` on the event and otherwise shows "Not stated". Send `legs` when you know the custodians.

## Limits

- Body limit: 512 KiB (524,288 bytes), also subject to Forge's web trigger payload limit.
- Best-effort 60 calls per minute per installation, including rejected authentication. The read/write counter is not atomic; this is not an internet-grade anti-abuse barrier.
- Split parents are refused before storing shipment data. Use the actual child batch ID.
- A valid accepted feed call has not yet been tested on the live site; automated feed tests are not a real transport-provider connection.
- One assessed file holds at most 5,000 readings.
- Times without a zone are read as UTC.
