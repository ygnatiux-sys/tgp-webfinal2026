import subprocess
import httpx
import json

for account in ["thegreatpuzzleproject@gmail.com", "ygnatiux@gmail.com"]:
    try:
        token = subprocess.check_output(f"gcloud auth print-access-token --account={account}", shell=True).decode().strip()
        r = httpx.get("https://cloudresourcemanager.googleapis.com/v1/projects", headers={"Authorization": f"Bearer {token}"})
        print(f"=== Projects for {account} (Status {r.status_code}) ===")
        if r.status_code == 200:
            for p in r.json().get("projects", []):
                print(f"  ID: {p.get('projectId')} | Num: {p.get('projectNumber')} | Name: {p.get('name')}")
        else:
            print("  Error:", r.text[:200])
    except Exception as e:
        print(f"  Failed: {e}")

