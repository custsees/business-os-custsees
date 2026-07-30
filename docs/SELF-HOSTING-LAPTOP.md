# Self-Hosting Business OS on a Surface Laptop (or Personal PC)

This guide provides step-by-step instructions for hosting **Business OS** (`app` + `daemon` + cloud Supabase) on a personal laptop (such as a Microsoft Surface i7) and exposing it securely to the internet with your own domain using **Cloudflare Tunnel**.

---

## Why Host on a Surface i7?

A Surface i7 laptop provides ample CPU and RAM performance to run the Next.js frontend and Node.js Agent Daemon. By keeping Supabase in the cloud, disk I/O on the laptop remains minimal.

### Hardware & Power Checklist
Before configuring software, adjust Windows power and thermal settings:

1. **Lid Close Action**:
   - Open `control.exe powercfg.cpl` -> *Choose what closing the lid does*.
   - Set **When I close the lid** (Plugged in) to **Do nothing**.
2. **Sleep Prevention**:
   - Open **Settings > System > Power & battery** -> Set **Screen and sleep** (Plugged in) to **Never**.
3. **Battery Health (Crucial for 24/7 Plugged-In Use)**:
   - Hold `Volume Up` while pressing `Power` on boot to enter Surface UEFI BIOS.
   - Enable **Battery Limit / Kiosk Mode** (caps battery charge at 50-80% to prevent swelling).
4. **Airflow**: Keep the laptop on a hard surface or stand for proper passive/active ventilation.

---

## Cost & Pricing Analysis

Self-hosting on a personal laptop significantly reduces operational costs compared to cloud hosting providers like AWS, GCP, or DigitalOcean, as your compute hardware is already paid for.

| Component / Service | Provider | Free Tier / Included? | Estimated Cost (USD) |
| :--- | :--- | :--- | :--- |
| **Server Hardware (Surface i7)** | Existing device | Yes ($0 capital cost) | **$0.00** |
| **Electricity (24/7 continuous)** | Home Power Utility (~25W load) | No | **~$2.00 – $3.50 / mo** |
| **Custom Domain Name** | Cloudflare / Namecheap | No | **~$0.85 – $1.25 / mo** ($10–$15/year) |
| **Ingress & Tunneling** | Cloudflare Tunnel | **Yes** (Unlimited bandwidth) | **$0.00** |
| **Zero Trust Authentication** | Cloudflare Zero Trust | **Yes** (Up to 50 users) | **$0.00** |
| **Database & Auth** | Supabase Cloud | **Yes** (500MB DB, 1GB Storage) | **$0.00** (Free Tier) |
| **Agent AI Inference** | Anthropic Claude API | Pay-per-token API key | **~$3.00 – $15.00 / mo** (Usage based) |
| **Voice / Speech (Optional)** | ElevenLabs / Groq | Yes (10k chars/mo free) | **$0.00 – $5.00 / mo** |
| **ESTIMATED TOTAL** | | | **~$6.00 – $20.00 / month** |

> [!NOTE]
> Contrast this with a managed VPS setup (e.g. 4vCPU / 8GB RAM VPS at ~$20–$40/mo + database hosting). Hosting on your Surface saves hardware fees, leaving only domain registration, minimal power consumption, and direct AI API usage.

---

## Architecture Overview

```
[ Internet User ] 
       │
       ▼ (HTTPS via custom domain: e.g. https://yourdomain.com)
[ Cloudflare Edge ]
       │
       ▼ (Outbound Encrypted Cloudflare Tunnel - No open ports required)
[ Surface Laptop ]
   ├── cloudflared (Docker container)
   ├── app (Next.js - Port 3000)
   └── daemon (Agent SDK - Port 3099)
       │
       ▼ (Cloud API calls)
[ Cloud Supabase & Anthropic API ]
```

---

## Step-by-Step Setup Guide

### 1. Prerequisites Setup
- **WSL2**: Run PowerShell as Admin: `wsl --install`
- **Docker Desktop**: Install Docker Desktop for Windows. Ensure *Use the WSL 2 based engine* is enabled, and check *Start Docker Desktop when you log in*.

### 2. Database Linking & Schema Deployment
From the repo root in PowerShell or WSL:
```bash
npx supabase link --project-ref <your-supabase-project-ref>
npx supabase db push
```

### 3. Environment Configuration (`.env`)
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```
Ensure the following variables are configured:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `OPENCLAW_GATEWAY_TOKEN` (generate with `openssl rand -hex 32`)
- `OWNER_EMAIL`
- `ANTHROPIC_API_KEY`
- `NEXT_PUBLIC_APP_URL=https://yourdomain.com`

### 4. Cloudflare Tunnel Configuration

1. **Cloudflare Zero Trust**:
   - Log into [Cloudflare Zero Trust Dashboard](https://one.dash.cloudflare.com/).
   - Go to **Networks > Tunnels > Add a tunnel**.
   - Select **Cloudflared connector** and name it (e.g., `business-os-surface`).
   - Copy the generated `TUNNEL_TOKEN`.

2. **Public Hostname Route**:
   - Add Hostname: `yourdomain.com` (or `app.yourdomain.com`).
   - Type: `HTTP`
   - URL: `app:3000`

3. **Add `cloudflared` to `docker-compose.yml`**:
   Add the container definition to your `docker-compose.yml`:
   ```yaml
   cloudflared:
     image: cloudflare/cloudflared:latest
     restart: unless-stopped
     command: tunnel --no-autoupdate run
     environment:
       - TUNNEL_TOKEN=${CLOUDFLARE_TUNNEL_TOKEN}
     depends_on:
       - app
   ```
   Add `CLOUDFLARE_TUNNEL_TOKEN=<your_token_here>` to your `.env` file.

### 5. Launch the Stack
Run the containers in detached mode:
```bash
docker compose up -d --build
```

Check status:
```bash
docker compose ps
docker compose logs -f cloudflared
```

---

## Operational Verification Matrix

1. **Local Health**: Test `http://localhost:3000` locally on the laptop.
2. **Public Domain Access**: Test `https://yourdomain.com` from a remote network (e.g., smartphone on mobile data).
3. **Lid-Closed Endurance**: Close the laptop lid while connected to AC power. Confirm domain remains accessible after 15+ minutes.
4. **Daemon SSE Streaming**: Open `/chat` on the remote device and send a test message to ensure full streaming responses work through the tunnel down to the local daemon.

---

## Security Concerns & Threat Model

Hosting a server on a personal laptop requires addressing physical, network, container, and authentication security vector risks:

### 1. Home Network Lateral Isolation
- **Risk**: If the laptop or Docker container is compromised, attackers might attempt lateral movement across your home Wi-Fi (accessing smart devices, personal NAS, or other PCs).
- **Mitigation**:
  - **No Open Ports**: Cloudflare Tunnel uses outbound-only connections. No router port forwarding (ports 80/443 remain closed to the internet).
  - **Guest Wi-Fi Isolation**: Put the Surface laptop on a dedicated **Guest Wi-Fi network / VLAN** with *AP Isolation / Client Isolation* enabled on your home router.

### 2. Unauthorized Signup & Public Access (`/signup`)
- **Risk**: Automated web crawlers or malicious users discovering `https://yourdomain.com` could attempt unauthorized account creation.
- **Mitigation**:
  - **Email Allowlisting**: Business OS locks administrative creation to `OWNER_EMAIL`.
  - **Cloudflare Zero Trust (Access Guard)**: Wrap your domain in Cloudflare Access. Any request to `yourdomain.com` will require a One-Time PIN (OTP) sent to your email before Cloudflare passes traffic to your laptop.

### 3. Agent Daemon Isolation (`daemon` port 3099)
- **Risk**: The agent daemon container handles tools and Claude Agent SDK execution. Direct external access to port 3099 would bypass auth.
- **Mitigation**:
  - **Internal Container Network Only**: `docker-compose.yml` uses `expose: - "3099"` without publishing `ports:`. Port 3099 is reachable **only** by the `app` container on the internal Docker bridge network.
  - **Bearer Token Auth**: Requests between `app` and `daemon` are authenticated with `OPENCLAW_GATEWAY_TOKEN`.

### 4. Physical Theft & Local Data Security
- **Risk**: Physical theft of the Surface laptop exposes database keys, environment secrets, and session transcripts stored on disk.
- **Mitigation**:
  - **BitLocker Encryption**: Enable Windows BitLocker full-disk encryption on the Surface drive.
  - **User Auth**: Require strong Windows user login password/PIN on boot.

### 5. Secrets Leakage (`.env`)
- **Risk**: Accidental commit of `.env` containing `SUPABASE_SERVICE_ROLE_KEY` or `ANTHROPIC_API_KEY`.
- **Mitigation**:
  - Keep `.env` strictly in `.gitignore`. Set file permissions (`chmod 600` in WSL). Rotate keys immediately if exposed.

---

## Advanced Security: Cloudflare Access Configuration

To achieve **Zero Attack Surface** (preventing unauthenticated users from even seeing the login screen):

1. Navigate to **Cloudflare Zero Trust > Access > Applications**.
2. Click **Add an application** -> Select **Self-hosted**.
3. Set Application Domain: `yourdomain.com`.
4. Create an Access Policy:
   - Action: **Allow**
   - Rule type: **Emails** -> Enter your email address.
5. Save. Now Cloudflare requires an email OTP challenge before any traffic reaches your Surface laptop.

