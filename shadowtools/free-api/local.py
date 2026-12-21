"""Run the service on a throw-away in-memory H2 database, bound to loopback only.

``python local.py``          start it and keep it running (Ctrl+C stops it).
``python local.py --check``  start it, run ``snapshot.py --check`` and stop it.
"""
import argparse
import os
import secrets
import shutil
import signal
import socket
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

HOST = '127.0.0.1'
PORT = 18082
HEALTH_URL = f'http://{HOST}:{PORT}/actuator/health'
STARTUP_SECONDS = 120


def environment():
    """Process environment with an isolated database and fresh random secrets."""
    return {
        **os.environ,
        'FREE_DB_URL': 'jdbc:h2:mem:play;MODE=PostgreSQL',
        'FREE_DB_USER': 'sa',
        'SPRING_DATASOURCE_PASSWORD': secrets.token_urlsafe(32),
        'SERVER_ADDRESS': HOST,
        'SERVER_PORT': str(PORT),
        'FREE_BRIDGE': os.getenv('FREE_BRIDGE') or secrets.token_urlsafe(36),
    }


def ensure_port_free():
    """Fail early instead of talking to a different service on the same port."""
    with socket.socket() as sock:
        sock.bind((HOST, PORT))


def start(env):
    """Start the service with Maven; H2 comes from the test classpath."""
    windows = os.name == 'nt'
    return subprocess.Popen(
        [shutil.which('mvn'), '-o', '-q', 'spring-boot:run', '-Dspring-boot.run.useTestClasspath=true'],
        env=env,
        start_new_session=not windows,
        creationflags=subprocess.CREATE_NEW_PROCESS_GROUP if windows else 0,
    )


def wait_until_healthy(proc):
    """Poll the health endpoint until it answers 200."""
    for _ in range(STARTUP_SECONDS):
        if proc.poll() is not None:
            raise SystemExit('Startup failed')
        try:
            with urllib.request.urlopen(HEALTH_URL, timeout=2) as response:
                if response.status == 200:
                    return
        except OSError:
            time.sleep(1)
    raise SystemExit('Startup timed out')


def stop(proc):
    """Terminate the whole process group of the service."""
    if proc.poll() is not None:
        return
    if os.name == 'nt':
        subprocess.run(['taskkill', '/PID', str(proc.pid), '/T', '/F'], check=True)
    else:
        os.killpg(proc.pid, signal.SIGTERM)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='run snapshot.py --check, then stop')
    args = parser.parse_args()
    os.chdir(Path(__file__).resolve().parent)
    env = environment()
    ensure_port_free()
    proc = start(env)
    try:
        wait_until_healthy(proc)
        if args.check:
            subprocess.run([sys.executable, 'snapshot.py', '--check'], env=env, check=True)
        else:
            proc.wait()
    except KeyboardInterrupt:
        pass
    finally:
        stop(proc)


if __name__ == '__main__':
    main()
