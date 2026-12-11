# Public sites in production (kiorly.com, business.kiorly.com) on Huawei Cloud

Design only. Nothing has been created; validated with `tofu validate`. The pages say "coming soon": no forms, sign-in or booking, and noindex until privacy and terms exist.

## Shape
One small ECS (1 vCPU, 2 GB) with a fixed public address (EIP), running Caddy, which serves the two pages and gets its own TLS certificates. The apex is a plain A record, so Google mail (MX) and the SPF and verification TXT records are not touched.
Not chosen: OBS + CDN. The apex would need an ALIAS record at the registrar, and the CDN's coverage of Egypt is unverified. Revisit when the real sites need a CDN.
Cost: a server, an EIP, a disk and traffic. This is more than static object hosting and has not been priced: check the console price calculator before applying.

## What the founder provides
1. A Huawei Cloud account with billing, and confirmation that the Cairo region is available to it, with its region id.
2. Deploy access: an IAM user for this stack only (ECS, VPC, EIP permissions) and its AK/SK, set as environment variables `HW_ACCESS_KEY` and `HW_SECRET_KEY` on the machine that runs OpenTofu. Never paste them into chat or a repository. A private OBS bucket for the state file (see envs/prod/backend.hcl.example).
3. Approval of the monthly cost.
4. After the apply, the DNS records at the registrar (Namecheap, Advanced DNS). `tofu output dns_records` prints them: `A @`, `A www`, `A business`, all to the same address. Remove any parking or redirect record on those three names. Leave MX and TXT as they are.

## Apply (not before 1 to 3)
    tofu init -backend-config=backend.hcl
    tofu apply -var region=<cairo region id>

## Not covered yet
A release step for the real site builds, monitoring and backups of the host, and privacy and terms pages.
