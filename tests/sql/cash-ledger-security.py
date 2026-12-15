"""Synthetic PostgreSQL security/concurrency checks. Existing local container only; no credentials/network."""
import concurrent.futures,json,pathlib,subprocess,uuid
ROOT=pathlib.Path(__file__).resolve().parents[2]
CONTAINER='am-phase1-pg'
DB='cash_ledger_test_'+uuid.uuid4().hex[:12]
A='11111111-1111-4111-8111-111111111111';B='22222222-2222-4222-8222-222222222222'
def shell(*args,input=None):return subprocess.run(args,input=input,text=True,encoding='utf-8',capture_output=True)
def sql(s,ok=True):
 r=shell('docker','exec','-i','-u','postgres',CONTAINER,'psql','-X','-A','-t','-v','ON_ERROR_STOP=1','-d',DB,input=s)
 if ok and r.returncode:raise AssertionError(r.stderr)
 return r
checks=[]
def check(name,condition):
 assert condition,name
 checks.append(name);print('PASS',name)
def owner(s,who=A):return f"SET ROLE authenticated; SET request.jwt.claim.sub='{who}'; "+s
q=lambda v:"'"+v.replace("'","''")+"'"
def insert(id,e,who=A,claimed=None,sup=None):return owner('INSERT INTO cash_ledger_events(id,user_id,supersedes,entry) VALUES('+','.join([q(id),q(claimed or who),q(sup) if sup else 'NULL',q(json.dumps({'version':1,**e}))+'::jsonb'])+');',who)
r=shell('docker','exec','-u','postgres',CONTAINER,'createdb',DB);assert r.returncode==0,r.stderr
try:
 sql("CREATE SCHEMA auth;CREATE TABLE auth.users(id uuid PRIMARY KEY);CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;GRANT USAGE ON SCHEMA public,auth TO authenticated;INSERT INTO auth.users VALUES ('"+A+"'),('"+B+"');")
 for name in ['supabase-schema.sql','docs/sql/task-019-cash-handovers.sql','docs/sql/task-021-cash-ledger-events.sql']:sql((ROOT/name).read_text(encoding='utf-8'))
 sql("GRANT SELECT ON expenses,payments,mortgages TO authenticated;INSERT INTO expenses(id,user_id,date,amount) VALUES('e','"+A+"','2027-01-03',100),('other','"+B+"','2027-01-03',100);")
 before=sql("SELECT md5(jsonb_agg(to_jsonb(e) ORDER BY id)::text) FROM expenses e;").stdout.strip()
 check('owner opening zero',sql(insert('opening',{'kind':'opening','date':'2027-01-01','amount':0})).returncode==0)
 check('other account cannot read',sql(owner('SELECT count(*) FROM cash_ledger_events;',B)).stdout.strip().endswith('0'))
 check('forged owner rejected',sql(insert('forged',{'kind':'opening','date':'2027-02-01','amount':1},B,A),False).returncode!=0)
 for statement in ['UPDATE cash_ledger_events SET entry=entry;',"DELETE FROM cash_ledger_events WHERE id='opening';"]:check('append-only '+statement.split()[0],sql(owner(statement),False).returncode!=0)
 check('anonymous denied',sql('SET ROLE anon;SELECT * FROM cash_ledger_events;',False).returncode!=0)
 annotation={'kind':'annotation','sourceType':'expense','sourceId':'e','dateStatus':'source','classification':'ordinary','payer':'personal','date':'','note':''}
 check('foreign source rejected',sql(insert('foreign',{**annotation,'sourceId':'other'}),False).returncode!=0)
 check('invalid separate confirmation rejected',sql(insert('bad-confirm',{**annotation,'separateConfirmed':'yes'}),False).returncode!=0)
 check('invalid separate source list rejected',sql(insert('bad-source-list',{**annotation,'separateSources':[10]}),False).returncode!=0)
 check('personal annotation',sql(insert('annotation',annotation)).returncode==0)
 check('annotation duplicate rejected',sql(insert('annotation2',annotation),False).returncode!=0)
 def repay(id,amount,sup=None):return insert(id,{'kind':'reimbursement','sourceId':'e','date':'2027-01-04','amount':amount,'note':'correction'},sup=sup)
 with concurrent.futures.ThreadPoolExecutor() as pool:r=list(pool.map(lambda id:sql(repay(id,80),False),['r1','r2']))
 check('concurrent reimbursement only one succeeds',sum(x.returncode==0 for x in r)==1)
 winner='r1' if r[0].returncode==0 else 'r2'
 check('over-reimbursement rejected',sql(repay('too-much',30),False).returncode!=0)
 check('reimbursement correction',sql(repay('correct',60,winner)).returncode==0)
 check('repeat correction rejected',sql(repay('correct-again',50,winner),False).returncode!=0)
 check('remaining partial reimbursement',sql(repay('partial',40)).returncode==0)
 check('funding cannot change under reimbursement',sql(insert('not-personal',{**annotation,'payer':'apartment','note':'correction'},sup='annotation'),False).returncode!=0)
 check('wrong kind rejected',sql(insert('bad',{'kind':'income','date':'2027-01-01','amount':10}),False).returncode!=0)
 check('invalid date rejected',sql(insert('bad-date',{'kind':'remittance','date':'2027-02-30','amount':10}),False).returncode!=0)
 check('duplicate opening rejected',sql(insert('opening2',{'kind':'opening','date':'2027-01-01','amount':5}),False).returncode!=0)
 check('cancel annotation with reimbursement refused',sql(insert('cancel-personal',{'kind':'cancel','note':'bad funding'},sup='annotation'),False).returncode!=0)
 check('other owner correction refused',sql(insert('foreign-correction',{'kind':'opening','date':'2027-01-01','amount':0,'note':'change'},B,B,'opening'),False).returncode!=0)
 check('string version rejected',sql(insert('string-version',{'version':'1','kind':'opening','date':'2027-02-01','amount':0}),False).returncode!=0)
 check('cash cancellation',sql(insert('cancel-opening',{'kind':'cancel','note':'recount'},sup='opening')).returncode==0)
 check('source expenses unchanged',before==sql("SELECT md5(jsonb_agg(to_jsonb(e) ORDER BY id)::text) FROM expenses e;").stdout.strip())
 print(str(len(checks))+' PostgreSQL checks passed; synthetic database '+DB)
finally:
 assert DB.startswith('cash_ledger_test_') and len(DB)==29
 r=shell('docker','exec','-u','postgres',CONTAINER,'dropdb',DB)
 if r.returncode:print('Cleanup failed for synthetic database',DB)
