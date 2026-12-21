"""Run the service in a fresh, loopback-only H2 database and optionally exercise it."""
import argparse,os,sys,subprocess,time,secrets,urllib.request,shutil,signal
from pathlib import Path

parser=argparse.ArgumentParser()
parser.add_argument('--test',action='store_true')
args=parser.parse_args()
os.chdir(Path(__file__).resolve().parent)
env={**os.environ,'FREE_DB_URL':'jdbc:h2:mem:play;MODE=PostgreSQL','FREE_DB_USER':'sa',
     'SPRING_DATASOURCE_PASSWORD':secrets.token_urlsafe(32),'SERVER_ADDRESS':'127.0.0.1',
     'SERVER_PORT':'18082','FREE_BRIDGE':secrets.token_urlsafe(36) if args.test else os.getenv('FREE_BRIDGE') or secrets.token_urlsafe(36)}
# Bind check prevents exercising a different service if the review port is occupied.
import socket
with socket.socket() as sock:sock.bind(('127.0.0.1',18082))
if args.test:
 subprocess.run([shutil.which('mvn'),'-o','-q','package'],check=True,env=env)
proc=subprocess.Popen([shutil.which('mvn'),'-o','-q','spring-boot:run','-Dspring-boot.run.useTestClasspath=true'],
    env=env,start_new_session=os.name!='nt',creationflags=subprocess.CREATE_NEW_PROCESS_GROUP if os.name=='nt' else 0)
try:
 for i in range(120):
  if proc.poll() is not None:raise SystemExit('Startup failed')
  try:
   with urllib.request.urlopen('http://127.0.0.1:18082/actuator/health',timeout=2) as res:
    if res.status==200:break
  except OSError:time.sleep(1)
 else:raise SystemExit('Startup timed out')
 if args.test:
  for command in [['snapshot.py','--check'],['check.py']]:
   subprocess.run([sys.executable,*command],env=env,check=True)
 else:proc.wait()
except KeyboardInterrupt:pass
finally:
 if proc.poll() is None:
  if os.name=='nt':
   subprocess.run(['taskkill','/PID',str(proc.pid),'/T','/F'],check=True)
  else:os.killpg(proc.pid,signal.SIGTERM)
