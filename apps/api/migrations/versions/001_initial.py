from alembic import op

revision = "001"
down_revision = None
ddl = """
create table users(id uuid primary key default gen_random_uuid(),email text unique not null,role text not null,created_at timestamptz default now());
create table sessions(id text primary key,user_id uuid references users on delete cascade,ip_hash text,expires_at timestamptz not null);
create index session_expiry on sessions(expires_at);
create table tokens(id text primary key,email text not null,used boolean default false,expires_at timestamptz not null);
create table models(id uuid primary key,name text unique not null,version text not null,stage text not null,card jsonb not null);
create unique index production on models(stage) where stage='production';
create sequence case_no;
create table cases(id uuid primary key default gen_random_uuid(),serial_no bigint unique default nextval('case_no'),session_id text references sessions on delete cascade,user_id uuid references users on delete cascade,model_id uuid not null references models,title text,profile jsonb not null,status text default 'draft',step int default 1,created_at timestamptz default now(),updated_at timestamptz default now(),is_hidden boolean default false,check(num_nonnulls(user_id,session_id)=1));
create index docket on cases(user_id,session_id,updated_at desc);
create table shares(case_id uuid primary key references cases on delete cascade,slug text unique not null,settings jsonb not null);
create table trials(id uuid primary key default gen_random_uuid(),case_id uuid not null references cases on delete cascade,kind text not null,parent_trial_id uuid references trials on delete cascade,model jsonb not null,rules jsonb not null,profile jsonb not null,changes jsonb not null,full_examination boolean not null,lang text not null,status text default 'queued',last_seq int default 0,verdict jsonb,error text,created_at timestamptz default now(),started_at timestamptz,finished_at timestamptz,duration_ms int,request_id text);
create unique index one_active on trials(case_id) where status in ('queued','running');
create index history on trials(case_id,created_at desc);
create index queue on trials(status,created_at);
create table stage_results(trial_id uuid references trials on delete cascade,stage text,status text,started_at timestamptz,finished_at timestamptz,duration_ms int,output jsonb,error text,primary key(trial_id,stage));
create table events(id uuid unique default gen_random_uuid(),trial_id uuid references trials on delete cascade,case_id uuid references cases on delete cascade,seq int,type text,stage text,agent text,ts timestamptz default clock_timestamp(),payload jsonb not null,schema_version int default 1,primary key(trial_id,seq));
create table evidence(trial_id uuid references trials on delete cascade,evidence_type text,rank int,data jsonb,primary key(trial_id,evidence_type,rank));
create table narrations(hash text primary key,result jsonb,created_at timestamptz default now());
create table testimony(trial_id uuid references trials on delete cascade,agent text,hash text references narrations on delete cascade,primary key(trial_id,agent));
create table idempotency(owner text,key text,body text,result jsonb,case_id uuid references cases on delete cascade,created_at timestamptz default now(),primary key(owner,key));
create table audit(id bigserial primary key,actor text,action text,target text,reason text,created_at timestamptz default now());
create table blocks(id uuid primary key default gen_random_uuid(),session_id_hash text,reason text,expires_at timestamptz,quota int);
create table settings(key text primary key,value jsonb);
create table jobs(trial_id uuid primary key references trials on delete cascade,updated_at timestamptz default now())
"""


def upgrade():
    for statement in ddl.strip().split(";"):
        op.execute(statement)


def downgrade():
    op.execute(
        "drop table jobs,settings,blocks,audit,idempotency,testimony,narrations,evidence,events,stage_results,trials,shares,cases,models,tokens,sessions,users"
    )
    op.execute("drop sequence case_no")
