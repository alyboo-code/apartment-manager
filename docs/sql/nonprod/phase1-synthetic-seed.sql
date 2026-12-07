-- Synthetic non-production fixture. Owner A mirrors reported shape only (no real data).
\set ON_ERROR_STOP 1
ALTER TABLE public.rooms ADD COLUMN IF NOT EXISTS data jsonb DEFAULT '{}'::jsonb;
INSERT INTO auth.users (id, aud, role, email) VALUES
 ('11111111-1111-4111-8111-111111111111','authenticated','authenticated','owner-a@example.test'),
 ('22222222-2222-4222-8222-222222222222','authenticated','authenticated','owner-b@example.test');
INSERT INTO public.rooms (id,user_id,number,tenant,rent,persons,status,active,data)
SELECT 'r'||lpad(i::text,2,'0'),'11111111-1111-4111-8111-111111111111','R'||lpad(i::text,2,'0'),'Synthetic '||i,3750,2,'active',true,
 CASE WHEN i<=8 THEN jsonb_build_object('opaque',i,'nested',jsonb_build_object('keep',true)) WHEN i=9 THEN NULL ELSE '{}'::jsonb END
FROM generate_series(1,21) i;
INSERT INTO public.rooms (id,user_id,number,tenant,data) VALUES ('b-room','22222222-2222-4222-8222-222222222222','R01','Other owner','{"other":1}');
INSERT INTO public.bills (id,user_id,"roomId",period,rent,electricity,water,"totalDue","paidAmount",balance,status,extras,"createdAt")
SELECT 'bill'||i,'11111111-1111-4111-8111-111111111111','r'||lpad(i::text,2,'0'),'2026-11',3750,1700,300,5750,0,5750,'unpaid','[]',1 FROM generate_series(1,18) i;
INSERT INTO public.payments (id,user_id,"billId",date,amount,mode,"createdAt")
SELECT 'pay'||i,'11111111-1111-4111-8111-111111111111',CASE WHEN i<=6 THEN 'bill'||i ELSE 'missing-bill' END,'2026-11-20',CASE WHEN i=7 THEN 4250 ELSE 4000 END,'Cash',1 FROM generate_series(1,7) i;
INSERT INTO public.payments (id,user_id,"billId",amount) SELECT 'orph'||i,'22222222-2222-4222-8222-222222222222','gone',99 FROM generate_series(1,7) i;
INSERT INTO public.settings (user_id) VALUES ('11111111-1111-4111-8111-111111111111') ON CONFLICT DO NOTHING;
