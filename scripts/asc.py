"""Talks to App Store Connect with the team's API key.

Registers the app's ID if Apple doesn't have it yet, prints the team ID,
and stops with a plain message if the app hasn't been created in App Store Connect.
Usage: python3 scripts/asc.py <bundle id> <display name>
Reads ASC_KEY_ID, ASC_ISSUER_ID and ASC_KEY_P8 from the environment.
"""
import json, os, sys, time, urllib.request, urllib.error
import jwt

BUNDLE, NAME = sys.argv[1], sys.argv[2]
API = "https://api.appstoreconnect.apple.com/v1"
token = jwt.encode(
    {"iss": os.environ["ASC_ISSUER_ID"], "iat": int(time.time()), "exp": int(time.time()) + 900, "aud": "appstoreconnect-v1"},
    os.environ["ASC_KEY_P8"], algorithm="ES256", headers={"kid": os.environ["ASC_KEY_ID"], "typ": "JWT"})

def call(method, path, body=None):
    req = urllib.request.Request(API + path, method=method, data=json.dumps(body).encode() if body else None,
                                 headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        print(f"App Store Connect said {e.code}: {e.read().decode()[:400]}", file=sys.stderr); sys.exit(2)

ids = call("GET", f"/bundleIds?filter[identifier]={BUNDLE}")["data"]
ids = [b for b in ids if b["attributes"]["identifier"] == BUNDLE]
if not ids:
    print(f"Registering the app ID {BUNDLE} with Apple.", file=sys.stderr)
    ids = [call("POST", "/bundleIds", {"data": {"type": "bundleIds", "attributes": {"identifier": BUNDLE, "name": NAME, "platform": "IOS"}}})["data"]]
team = ids[0]["attributes"]["seedId"]

apps = call("GET", f"/apps?filter[bundleId]={BUNDLE}")["data"]
if not apps:
    print(f"::error::The app isn't in App Store Connect yet. On appstoreconnect.apple.com: Apps, the + button, New App, "
          f"platform iOS, bundle ID {BUNDLE}. Then run this workflow again.", file=sys.stderr)
    print(team); sys.exit(3)
print("App found in App Store Connect:", apps[0]["attributes"]["name"], file=sys.stderr)
print(team)
