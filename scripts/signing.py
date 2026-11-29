#!/usr/bin/env python3
"""Make, or take away, what Apple needs to sign one upload.

Automatic signing wants a registered iPhone, which a build machine doesn't have
(found on Word Burn). So each run makes its own distribution certificate and
App Store profile through the API, and removes both at the end.

  python3 scripts/signing.py make  <bundle id> <profile name> <folder>
  python3 scripts/signing.py clean <folder>
Reads ASC_KEY_ID, ASC_ISSUER_ID and ASC_KEY_P8 from the environment. Never prints them.
"""
import base64, json, os, subprocess, sys, time, urllib.request, urllib.error
import jwt

API = "https://api.appstoreconnect.apple.com/v1"

def token():
    now = int(time.time())
    return jwt.encode({"iss": os.environ["ASC_ISSUER_ID"], "iat": now, "exp": now + 900, "aud": "appstoreconnect-v1"},
                      os.environ["ASC_KEY_P8"], algorithm="ES256", headers={"kid": os.environ["ASC_KEY_ID"], "typ": "JWT"})

def call(method, path, body=None, ok_missing=False):
    req = urllib.request.Request(API + path, method=method, data=json.dumps(body).encode() if body else None,
                                 headers={"Authorization": f"Bearer {token()}", "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req) as r:
            raw = r.read()
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        if ok_missing and e.code == 404: return {}
        print(f"Apple said no ({e.code}): {e.read().decode()[:500]}", file=sys.stderr); sys.exit(2)

def make(bundle, name, folder):
    os.makedirs(folder, exist_ok=True)
    key, csr = f"{folder}/key.pem", f"{folder}/request.csr"
    subprocess.run(["openssl", "req", "-new", "-newkey", "rsa:2048", "-nodes", "-keyout", key, "-out", csr,
                    "-subj", "/CN=Senet upload"], check=True, capture_output=True)
    cert = call("POST", "/certificates", {"data": {"type": "certificates", "attributes": {
        "certificateType": "DISTRIBUTION", "csrContent": open(csr).read()}}})["data"]
    open(f"{folder}/cert-id", "w").write(cert["id"])
    der = base64.b64decode(cert["attributes"]["certificateContent"])
    pem = subprocess.run(["openssl", "x509", "-inform", "DER", "-outform", "PEM"], input=der, capture_output=True, check=True).stdout
    open(f"{folder}/cert.pem", "wb").write(pem)
    ids = [b for b in call("GET", f"/bundleIds?filter[identifier]={bundle}")["data"] if b["attributes"]["identifier"] == bundle]
    if not ids: print(f"The app ID {bundle} isn't registered.", file=sys.stderr); sys.exit(2)
    prof = call("POST", "/profiles", {"data": {"type": "profiles", "attributes": {"name": name, "profileType": "IOS_APP_STORE"},
        "relationships": {"bundleId": {"data": {"type": "bundleIds", "id": ids[0]["id"]}},
                          "certificates": {"data": [{"type": "certificates", "id": cert["id"]}]}}}})["data"]
    open(f"{folder}/profile-id", "w").write(prof["id"])
    open(f"{folder}/profile.mobileprovision", "wb").write(base64.b64decode(prof["attributes"]["profileContent"]))
    print(f"Made a one-run certificate and profile ({name}).", file=sys.stderr)

def clean(folder):
    for kind, path in (("profiles", "profile-id"), ("certificates", "cert-id")):
        f = f"{folder}/{path}"
        if os.path.exists(f):
            call("DELETE", f"/{kind}/{open(f).read().strip()}", ok_missing=True)
            print(f"Removed this run's {kind[:-1]}.", file=sys.stderr)

if __name__ == "__main__":
    make(*sys.argv[2:5]) if sys.argv[1] == "make" else clean(sys.argv[2])
