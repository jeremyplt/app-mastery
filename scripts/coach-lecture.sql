-- Accès en lecture seule du coach (Nolan) et de son Claude Code à la base.
-- Appliqué le 12/12/2026 (migrations admin_users_role_coach et
-- coach_schema_lecture_seule). Le mot de passe de coach_lecture n'est
-- jamais écrit ici : il a été posé à part, sous forme de hash SCRAM.
--
-- Connexion : aws-1-eu-west-1.pooler.supabase.com:5432, utilisateur
-- coach_lecture.wvmjmsefnslpdgglyweu. Le coach ne voit que le schéma coach ;
-- public (compta, factures, ressentis...), perso et noel lui sont refusés, et
-- toute écriture aussi. Pour couper l'accès : alter role coach_lecture nologin;
-- Pour ajouter une donnée : une vue de plus dans coach (le droit de lecture
-- suit tout seul, grâce aux privilèges par défaut).

alter table public.admin_users drop constraint if exists admin_users_role_check;
alter table public.admin_users add constraint admin_users_role_check check (role in ('owner','member','closer','coach'));

create schema if not exists coach;

create or replace view coach.students as
select id, created_at, sale_id, name, email, phone, app, start_date, payment_label, payments,
       kickoff, audit_done, app_published, first_sale, bilan_done, ten_k, guarantee, milestones_auto,
       notes, consignes_ia, archived, links, socials, last_contact_at,
       questionnaire_sent_at, questionnaire_answered_at, questionnaire,
       kickoff_call_at, closing_call_at, skool_invited_at
from public.students;

create or replace view coach.sales as
select id, created_at, email, first_name, last_name, phone, offer, total_amount, currency, installments,
       start_date, contract_status, contract_signed_at, skool_invited_at, archived, origin, utm, notes
from public.sales;

create or replace view coach.sale_payments as
select p.id, p.sale_id, st.id as student_id, st.name as student_name, p.position, p.amount, p.due_date, p.paid, p.paid_at
from public.sale_payments p left join public.students st on st.sale_id = p.sale_id;

create or replace view coach.whatsapp_threads as
select contact, contact_name, student_id, last_inbound_at, last_outbound_at, summary, points, draft,
       needs_reply, suspicious, summarized_at, summarized_through, handled_at, updated_at
from public.whatsapp_threads;

create or replace view coach.whatsapp_messages as
select id, contact, contact_name, direction, origin, type, body, media_type, transcript, sent_at, auto
from public.whatsapp_messages;

create or replace view coach.student_questions as select * from public.student_questions;

create or replace view coach.call_preps as
select id, created_at, student_id, starts_at, title, statut, fiche, checked, generated_at from public.call_preps;

create or replace view coach.skool_lessons as select id, cours, module, titre, url, ordre from public.skool_lessons;

create or replace view coach.inspiration_requests as
select id, student_id, niche, mots_cles, statut, section_titre, lien, nb_liens, created_at, updated_at
from public.inspiration_requests;

create or replace view coach.crm_leads as
select id, created_at, email, first_name, phone, source, age, profession, objectif, qualified, invest,
       contacted, replied, call_booked, call_booked_at, disqualified, unreachable, notes, client, client_at,
       vsl_watch_seconds, utm_source, utm_medium, utm_campaign
from public.crm_leads;

create or replace view coach.candidatures as
select id, created_at, first_name, email, phone, q1_stage, q2_goal, q3_revenue, q4_status, q5_attentes, q6_hours,
       score, qualified, budget_ready, utm_source, utm_medium, utm_campaign
from public.candidatures;

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'coach_lecture') then
    create role coach_lecture nologin noinherit connection limit 5;
  end if;
end $$;
alter role coach_lecture set default_transaction_read_only = on;
alter role coach_lecture set statement_timeout = '30s';
alter role coach_lecture set idle_in_transaction_session_timeout = '60s';
alter role coach_lecture set search_path = coach;
grant usage on schema coach to coach_lecture;
grant select on all tables in schema coach to coach_lecture;
alter default privileges in schema coach grant select on tables to coach_lecture;
-- Puis, à part : alter role coach_lecture with login password 'SCRAM-SHA-256$...';
