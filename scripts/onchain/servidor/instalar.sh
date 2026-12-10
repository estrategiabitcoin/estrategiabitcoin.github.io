#!/bin/bash
# Monta o servidor do nó do EB do zero (Ubuntu 24.04). Roda uma vez, como root, pelo cloud-init.
# O que faz: Bitcoin Core podado (assinaturas conferidas), coleta diária dos indicadores, firewall e
# atualizações automáticas. Ninguém precisa entrar no servidor, a não ser para ler o token (comando eb-token).
set -euo pipefail
VERSAO="${BITCOIN_VERSAO:-31.1}"
RAMO="${EB_RAMO:-eb-pro-membros}"
REPO="https://github.com/estrategiabitcoin/estrategiabitcoin.github.io.git"
URL_INGERIR="${EB_INGERIR_URL:-https://zufdshtgqfosnxvjyoms.supabase.co/functions/v1/ingerir}"
exec > >(tee -a /var/log/eb-instalar.log) 2>&1
echo "== início $(date -u)"

export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -yq curl gnupg git python3 ufw unattended-upgrades

# 1. Firewall: só SSH entra; o nó não precisa receber conexões
ufw default deny incoming && ufw default allow outgoing && ufw allow OpenSSH && ufw --force enable

# 2. Bitcoin Core oficial, com SHA256SUMS assinado por pelo menos 3 construtores conhecidos (guix.sigs)
tmp=$(mktemp -d); cd "$tmp"
arq="bitcoin-${VERSAO}-x86_64-linux-gnu.tar.gz"
base="https://bitcoincore.org/bin/bitcoin-core-${VERSAO}"
curl -fsSLO "$base/$arq" && curl -fsSLO "$base/SHA256SUMS" && curl -fsSLO "$base/SHA256SUMS.asc"
git clone -q --depth 1 https://github.com/bitcoin-core/guix.sigs.git
gpg -q --import guix.sigs/builder-keys/*.gpg 2>/dev/null || true
boas=$(gpg --status-fd 1 --verify SHA256SUMS.asc SHA256SUMS 2>/dev/null | grep -c '^\[GNUPG:\] GOODSIG' || true)
if [ "$boas" -lt 3 ]; then echo "ERRO: só $boas assinaturas válidas no SHA256SUMS"; exit 1; fi
grep " $arq\$" SHA256SUMS | sha256sum -c -
tar xzf "$arq"
install -m 0755 -o root -g root -t /usr/local/bin "bitcoin-${VERSAO}"/bin/bitcoind "bitcoin-${VERSAO}"/bin/bitcoin-cli
cd / && rm -rf "$tmp"

# 3. Usuários: "bitcoin" roda o nó; "eb" roda a coleta e lê o cookie do RPC pelo grupo
id bitcoin >/dev/null 2>&1 || useradd -r -m -d /var/lib/bitcoind -s /usr/sbin/nologin bitcoin
id eb >/dev/null 2>&1 || useradd -r -m -d /var/lib/eb-coleta -s /usr/sbin/nologin -G bitcoin eb
mkdir -p /etc/bitcoin
cat > /etc/bitcoin/bitcoin.conf <<CONF
# Nó podado do EB: valida tudo, guarda só os blocos recentes. Não tem carteira.
server=1
prune=2000
coinstatsindex=1
disablewallet=1
dbcache=3000
maxconnections=24
listen=0
rpcbind=127.0.0.1
rpcallowip=127.0.0.1
rpccookieperms=group
CONF
cat > /etc/systemd/system/bitcoind.service <<UNIT
[Unit]
Description=Bitcoin Core (nó do EB)
After=network-online.target
Wants=network-online.target
[Service]
User=bitcoin
Group=bitcoin
ExecStart=/usr/local/bin/bitcoind -conf=/etc/bitcoin/bitcoin.conf -datadir=/var/lib/bitcoind
Restart=on-failure
TimeoutStopSec=600
UMask=0027
[Install]
WantedBy=multi-user.target
UNIT
chmod 750 /var/lib/bitcoind

# 4. Coleta diária: código do repositório público do EB, token gerado aqui mesmo
git clone -q --depth 1 -b "$RAMO" "$REPO" /opt/eb
if [ ! -f /etc/eb-coleta.env ]; then
  umask 077
  printf 'EB_INGERIR_URL=%s\nEB_INGERIR_TOKEN=%s\nBITCOIN_DATADIR=/var/lib/bitcoind\nEB_PASTA=/var/lib/eb-coleta\n' \
    "$URL_INGERIR" "$(openssl rand -hex 32)" > /etc/eb-coleta.env
  chown root:eb /etc/eb-coleta.env && chmod 640 /etc/eb-coleta.env
fi
cat > /usr/local/bin/eb-token <<'TOK'
#!/bin/sh
# Mostra o token que vai no segredo INGERIR_TOKEN do Supabase do EB.
sudo sed -n 's/^EB_INGERIR_TOKEN=//p' /etc/eb-coleta.env
TOK
chmod 755 /usr/local/bin/eb-token
cat > /usr/local/bin/eb-status <<'ST'
#!/bin/sh
# Situação do nó e da última coleta.
sudo -u bitcoin bitcoin-cli -datadir=/var/lib/bitcoind getblockchaininfo | grep -E '"(blocks|headers|verificationprogress|size_on_disk)"'
ls -1t /var/lib/eb-coleta/dia-*.json 2>/dev/null | head -1
journalctl -u eb-coleta --no-pager -n 5
ST
chmod 755 /usr/local/bin/eb-status
cat > /etc/systemd/system/eb-coleta.service <<UNIT
[Unit]
Description=Coleta diária dos indicadores do EB
After=bitcoind.service
Requires=bitcoind.service
[Service]
Type=oneshot
User=eb
Group=eb
EnvironmentFile=/etc/eb-coleta.env
ExecStartPre=+/usr/bin/git -C /opt/eb pull -q --ff-only
ExecStart=/usr/bin/python3 /opt/eb/scripts/onchain/coletar.py
TimeoutStartSec=4h
UNIT
cat > /etc/systemd/system/eb-coleta.timer <<UNIT
[Unit]
Description=Coleta do EB todo dia às 00:30 UTC (21:30 em Brasília), logo após o fechamento diário
[Timer]
OnCalendar=*-*-* 00:30:00 UTC
Persistent=true
[Install]
WantedBy=timers.target
UNIT
# o retrato do UTXO é gravado pelo bitcoind (usuário bitcoin) e lido/apagado pela coleta (usuário eb)
install -d -o eb -g eb -m 0751 /var/lib/eb-coleta
install -d -o bitcoin -g eb -m 2770 /var/lib/eb-coleta/retrato
chown -R root:root /opt/eb   # o código não pode ser alterado pelo usuário da coleta
git config --system --add safe.directory /opt/eb

# 5. Liga tudo
systemctl daemon-reload
systemctl enable --now bitcoind.service eb-coleta.timer
echo "== fim $(date -u): nó sincronizando (1 a 3 dias). Veja com: eb-status"
