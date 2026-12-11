# Gallery infrastructure (AWS CDK)

Infrastructure for the `/gallery` feature on adrianbinkley.com. Everything deploys to **us-east-1**.
This package is standalone: it has its own `package.json` and does not affect the Angular app's dependencies.

## What gets created (`GalleryPhotoStack`)

| Resource | Purpose |
| --- | --- |
| S3 bucket (private, encrypted, TLS-only, **retained on stack delete**) | Holds originals, renditions and the manifest |
| Lambda `PhotoProcessor` (Node 22, arm64, 2 GB) | On upload/delete of `originals/*.jpg`: makes the 400px and 3000px JPEGs, records EXIF + tags, rewrites `manifest.json` |
| IAM role for the Lambda | Reads `originals/`; writes/deletes only derived objects. It cannot modify or delete originals |
| CloudFront distribution (origin access control) | The only public entry point. Serves `thumbs/*`, `display/*`, `manifest.json`; every other path returns 403 |

Bucket layout:

```
originals/   <- you upload here. Private, never served.
thumbs/      400px long edge   (served)
display/     3000px long edge  (served)
meta/        one JSON file per photo, input to the manifest (private)
manifest.json   the gallery index (served): all photos, their EXIF fields and tags
```

The website has no AWS credentials at all. It only makes public, read-only HTTPS requests to the CloudFront domain.
Originals are never reachable from the internet, and the served renditions have all metadata (including GPS) removed.

## One-time setup

1. Install Node 20+ and the [AWS CLI](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html).
2. Configure credentials for the AWS account that hosts adrianbinkley.com, then confirm with `aws sts get-caller-identity`.
3. Install dependencies and run the tests:
   ```sh
   cd infra
   npm ci
   npm test
   ```
4. Bootstrap CDK in the account (once per account and region):
   ```sh
   npx cdk bootstrap aws://<ACCOUNT_ID>/us-east-1
   ```

## Deploy

`npm run diff` and `npm run deploy` first build the Lambda bundle (this downloads the Linux arm64 build of `sharp`, so no Docker is needed and it works from any OS).

```sh
cd infra
npm run diff      # preview
npm run deploy
```

By default CORS allows `https://adrianbinkley.com` and `https://www.adrianbinkley.com`. To also allow local development:

```sh
npm run deploy -- -c allowedOrigins=https://adrianbinkley.com,https://www.adrianbinkley.com,http://localhost:4200
```

When it finishes, note the stack outputs: `BucketName`, `CdnDomain`, `ProcessorFunctionName`, `CdnDistributionId`.

## Test the pipeline (plan step 3)

Export a JPEG from Darktable with your keywords included (Darktable: export module, Metadata preferences, tick "tags"), then:

```sh
BUCKET=<BucketName output>
CDN=<CdnDomain output>

aws s3 cp my-photo.jpg s3://$BUCKET/originals/my-photo.jpg
sleep 15
aws s3 ls s3://$BUCKET/ --recursive          # expect thumbs/, display/, meta/, manifest.json
curl -s https://$CDN/manifest.json | head -c 1500
curl -sI https://$CDN/thumbs/<id from manifest>.jpg   # expect 200, image/jpeg
curl -sI https://$CDN/originals/my-photo.jpg          # expect 403
curl -sI https://$CDN/meta/<id>.json                  # expect 403
```

Check that the manifest entry has the expected `dateTaken`, `fNumber`, `exposureTime`, `iso`, `focalLength` and `tags`.
If the Lambda did not run, look at its logs: `aws logs tail /aws/lambda/<ProcessorFunctionName> --follow` (or CloudWatch in the console).

## Day-to-day use

- **Add photos:** upload JPEGs (`.jpg` / `.jpeg`) to `originals/`. The console works too. Within a few seconds they appear in the manifest.
- **Remove a photo:** delete it from `originals/`. Its renditions and manifest entry are removed automatically.
- **Replace/re-export a photo with the same filename:** it is reprocessed, but CloudFront and browsers cache images for up to a day. To force it: `aws cloudfront create-invalidation --distribution-id <CdnDistributionId> --paths '/thumbs/*' '/display/*' '/manifest.json'`.
- **Rebuild the manifest by hand** (e.g. after editing `meta/` files): `aws lambda invoke --function-name <ProcessorFunctionName> --payload '{"rebuild":true}' --cli-binary-format raw-in-base64-out /dev/stdout`
- **Tags:** the Lambda reads IPTC "Keywords" and XMP `dc:subject`. Tags are lowercased and de-duplicated; hierarchical tags (`a|b`) and `darktable|...` bookkeeping tags are ignored. Tags changed in Darktable need a re-export and re-upload.
- Only JPEG originals are processed. Other file types in `originals/` are ignored.

## Costs

At 20-500 photos and a handful of visitors the expected cost is well under $1/month. S3 storage for 500 originals of ~30 MB is about 15 GB (~$0.35/month); Lambda, CloudFront and logs fall inside the free tiers. Photo uploads are the only real cost driver, so the budget alerts you created cover this.

## Notes and limits

- Anyone who learns a CloudFront URL can load that 400px/3000px image directly; there is no login. Originals can't be fetched this way.
- The bucket is retained if you run `cdk destroy`, because it holds the only copies of the originals. Empty and delete it by hand if you really want it gone.
- The Lambda is triggered per upload. Uploading dozens of photos at once works (they run in parallel and the manifest is written with conditional writes so none are lost), but it may briefly show a partial gallery.

## Teardown

```sh
npx cdk destroy --all
```
