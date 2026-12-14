# SunnyClassDrive — authenticated uploads, public downloads

## Access behavior
- Anyone can browse the library and download public files without signing in.
- Users must sign in with Google through Firebase before uploading. First-time Google sign-ins create their account automatically.
- New uploads are stored in the public Supabase Storage bucket named `school-files`.
- Existing Firebase Storage links may remain in the library; new uploads use Supabase.

## 1. Firebase Authentication
The website supports **Google sign-in** and **email/password accounts**. In Firebase Console → Authentication → Sign-in method, enable **Google** and **Email/Password**. Email/password registration sends a verification email; users must verify their address before they can sign in. The website does not provide phone/OTP login.

In Firebase Console → Authentication → Settings → Authorized domains, make sure these website hosts are listed:
- `tpsschool.vercel.app`
- `tpsschool.github.io`

New users are registered automatically the first time they continue with Google. Email users can create an account with a password; they must verify the email address before signing in. Returning users sign in with the same Google account or email/password they registered with.

## 2. Firestore rules
Publish the rules from `firestore.rules` in Firebase Console → Firestore Database → Rules. They allow public reads, authenticated uploads tied to the signed-in user's UID, and rename/delete operations by the file owner or configured administrator.

## 3. Supabase Storage bucket
In Supabase Dashboard → Storage, create a bucket named **school-files** and mark it **Public**. Do not create anonymous upload policies. Public access is needed for reading/downloading; the Edge Function performs uploads using its server-side service-role key.

## 4. Deploy the Supabase Edge Function
The function source is `supabase/functions/upload-file/index.ts`. Deploy it with the name `upload-file`. In the function settings, turn **Verify JWT OFF** because this function validates the Firebase ID token itself.

Set these Edge Function secrets in Supabase:
- `FIREBASE_WEB_API_KEY`: the Firebase web API key already present in `app.js`.
- `SUPABASE_URL`: `https://vwewwowlpaqdtutyniou.supabase.co`.
- `SUPABASE_SERVICE_ROLE_KEY`: your Supabase service-role/secret key. Store it only in Supabase Function Secrets. Never put it in `app.js`, GitHub, or a public message.

CLI commands (run locally from the repository folder):
```bash
supabase functions deploy upload-file --no-verify-jwt
supabase secrets set FIREBASE_WEB_API_KEY=YOUR_FIREBASE_WEB_API_KEY SUPABASE_URL=https://vwewwowlpaqdtutyniou.supabase.co SUPABASE_SERVICE_ROLE_KEY=YOUR_SUPABASE_SERVICE_ROLE_KEY
```
Replace placeholders in your own terminal. Do not share the service-role key.

## 5. Deploy the delete function
The source is `supabase/functions/delete-file/index.ts`. Deploy it with JWT verification OFF; it validates the Firebase ID token itself. It uses the existing `FIREBASE_WEB_API_KEY`, `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY` secrets.

```bash
supabase functions deploy delete-file --no-verify-jwt
```

Also publish the updated `firestore.rules` in Firebase Console → Firestore Database → Rules. Without the updated rules, rename and metadata deletion will be rejected.

## 6. Test
1. Open TPS School and choose **Sign in / Register**. Continue with Google, or create an email/password account and verify the email address before signing in.
2. Upload a small PDF.
3. Check that it appears in the library.
4. Open the site in a private browser window; the file should appear and download without signing in.

**Important:** GitHub Pages only hosts the static website. Updating the Edge Function source in GitHub does not deploy it to Supabase; the function must be deployed separately.


## 7. Rename files and administrator access

The website and Firestore rules recognize these three Firebase Authentication UIDs as SunnyClass administrators:
- `PzIm63AR4yZg3yqB5RjecaJ5D4J2`
- `QWd1iO1NmOeN3SuWwYEXiGrsZqC3`
- `iTiM8SRYz3OIvNJURoo3QkiuLrr1`

Publish the current contents of `firestore.rules` in Firebase Console → Firestore Database → Rules. This is required for all three administrators to manage other users' files and notices, and for Sanskrit uploads to be accepted.

In Supabase Dashboard → Edge Functions → Secrets, set `ADMIN_FIREBASE_UIDS` to the three UIDs above, separated by commas (no spaces are required). The `delete-file` and `rename-file` functions use this server-side list independently of the website. Keep the existing Firebase and Supabase service secrets private.

Deploy both functions with Verify JWT OFF:
```bash
supabase functions deploy rename-file --no-verify-jwt
supabase functions deploy delete-file --no-verify-jwt
```

The GitHub Pages website update does not automatically publish Firestore rules or deploy Supabase Edge Functions. Those are separate services and must be updated in their respective dashboards/CLI.

## 8. Current website features

Sunny AI has been retired from the public website. The main page provides global file search and the class/subject library browser.
