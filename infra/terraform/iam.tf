# Dedicated to the app's own S3 access (lib/backup, lib/publish) — never
# your personal admin login. Scoped to exactly this bucket, nothing else.
resource "aws_iam_user" "app" {
  name = "warriors-admin-portal-app"
}

resource "aws_iam_user_policy" "app_bucket_access" {
  name = "warriors-admin-portal-bucket-access"
  user = aws_iam_user.app.name

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        # s3:HeadBucket is a distinct action from s3:ListBucket (confirmed
        # via `aws iam simulate-principal-policy` — AWS treats them as
        # needing different authorization info) and is what GET /api/health
        # calls via HeadBucketCommand to verify connectivity without
        # reading/listing objects.
        Sid      = "ListBucket"
        Effect   = "Allow"
        Action   = ["s3:ListBucket", "s3:HeadBucket"]
        Resource = [aws_s3_bucket.app.arn]
      },
      {
        # No s3:DeleteObject here: backup, restore, and publish only ever
        # read/write objects. Expiring old backups is handled by the
        # bucket's own lifecycle rule, which needs no user permission.
        Sid      = "ReadWriteObjects"
        Effect   = "Allow"
        Action   = ["s3:GetObject", "s3:PutObject"]
        Resource = ["${aws_s3_bucket.app.arn}/*"]
      },
      {
        # Replacing or deleting an opponent's logo removes the old object
        # (add-opponents design D2/D7). Scoped to opponents/ only, so these
        # credentials still can't delete publish artifacts or backups.
        Sid      = "DeleteOpponentLogos"
        Effect   = "Allow"
        Action   = ["s3:DeleteObject"]
        Resource = ["${aws_s3_bucket.app.arn}/opponents/*"]
      },
      {
        # Deleting a game photo removes its processed object (add-game-photos
        # design D6). Scoped to games/ only, for the same reason as above.
        Sid      = "DeleteGamePhotos"
        Effect   = "Allow"
        Action   = ["s3:DeleteObject"]
        Resource = ["${aws_s3_bucket.app.arn}/games/*"]
      },
      {
        # Replacing or deleting an award's photo, or deleting the award,
        # removes the old object (add-awards). Scoped to awards/ only, for
        # the same reason as above.
        Sid      = "DeleteAwardPhotos"
        Effect   = "Allow"
        Action   = ["s3:DeleteObject"]
        Resource = ["${aws_s3_bucket.app.arn}/awards/*"]
      },
      {
        # Replacing or removing a player's photo removes the old object
        # (add-player-photos design D7). Scoped to players/ only, for the
        # same reason as above.
        Sid      = "DeletePlayerPhotos"
        Effect   = "Allow"
        Action   = ["s3:DeleteObject"]
        Resource = ["${aws_s3_bucket.app.arn}/players/*"]
      },
      {
        # Deleting a home page carousel slide removes its photo
        # (manage-home-carousel design D9). Scoped to home/ only, for the
        # same reason as above.
        Sid      = "DeleteHomeSlides"
        Effect   = "Allow"
        Action   = ["s3:DeleteObject"]
        Resource = ["${aws_s3_bucket.app.arn}/home/*"]
      },
      {
        # Replacing or deleting a photo on the history timeline removes the
        # old object (add-history-timeline design D8). Scoped to history/
        # only, for the same reason as above.
        Sid      = "DeleteHistoryPhotos"
        Effect   = "Allow"
        Action   = ["s3:DeleteObject"]
        Resource = ["${aws_s3_bucket.app.arn}/history/*"]
      },
      {
        # lib/publish/cdn.ts calls CreateInvalidationCommand using these
        # same credentials (docs/02-architecture.md's CDN_INVALIDATION
        # config) — scoped to this one distribution, nothing account-wide.
        Sid      = "CloudFrontInvalidation"
        Effect   = "Allow"
        Action   = ["cloudfront:CreateInvalidation"]
        Resource = [aws_cloudfront_distribution.app.arn]
      }
    ]
  })
}

resource "aws_iam_access_key" "app" {
  user = aws_iam_user.app.name
}
