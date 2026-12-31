-- Schema setup for a NEW, EMPTY Supabase project.
-- Run the whole file once in the SQL Editor. It creates the structure and the default waste_columns rows.

BEGIN;
--
-- PostgreSQL database dump
--


-- Dumped from database version 17.6
-- Dumped by pg_dump version 17.12 (Debian 17.12-1.pgdg13+1)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: Audit Log Action Type; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."Audit Log Action Type" AS ENUM (
    'INSERT',
    'RESTORE',
    'DROP COLUMN',
    'ADD COLUMN',
    'DELETE',
    'UPDATE'
);


--
-- Name: Audit Log Status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."Audit Log Status" AS ENUM (
    'RESTORED',
    'PENDING RESTORE',
    'EXPIRED',
    'INFO LOG'
);


--
-- Name: Data Resources Value; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."Data Resources Value" AS ENUM (
    'Form Submission',
    'Manual Entry',
    'Batch Upload'
);


--
-- Name: Kpi Aggregation; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."Kpi Aggregation" AS ENUM (
    'sum',
    'average',
    'count'
);


--
-- Name: Kpi Target Status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."Kpi Target Status" AS ENUM (
    'On Track',
    'Behind',
    'Achieved'
);


--
-- Name: Main Disposal Method; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."Main Disposal Method" AS ENUM (
    'Landfill',
    'Recycling',
    'Composting',
    'Anaerobic Digestion'
);


--
-- Name: Submission Anomaly Status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."Submission Anomaly Status" AS ENUM (
    'INACTIVE',
    'ACTIVE'
);


--
-- Name: Waste Field Types; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."Waste Field Types" AS ENUM (
    'text',
    'numeric',
    'date',
    'integer',
    'boolean'
);


--
-- Name: Waste Submission Status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."Waste Submission Status" AS ENUM (
    'Approved',
    'Rejected',
    'Pending'
);


--
-- Name: add_waste_data_column(text, text, text, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.add_waste_data_column(col_name text, col_type text, default_val text DEFAULT NULL::text, col_label text DEFAULT NULL::text, col_unit text DEFAULT NULL::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    AS $_$
BEGIN
    -- 1. Validate column name format (lowercase alphanumeric and underscores only)
    IF col_name !~ '^[a-z0-9_]+$' THEN
        RAISE EXCEPTION 'Invalid column name format: %', col_name;
    END IF;

    -- 2. Whitelist validation for allowed data types
    IF col_type NOT IN ('text', 'integer', 'numeric', 'date', 'boolean') THEN
        RAISE EXCEPTION 'Invalid or unauthorized column type: %', col_type;
    END IF;

    -- 3. Add the column to waste_submissions & waste_submissions_recovery (DDL operation)
    IF default_val IS NOT NULL THEN
        EXECUTE format(
            'ALTER TABLE public.waste_submissions ADD COLUMN IF NOT EXISTS %I %s DEFAULT %L',
            col_name,
            col_type,
            default_val
        );
        EXECUTE format(
            'ALTER TABLE public.waste_submissions_recovery ADD COLUMN IF NOT EXISTS %I %s DEFAULT %L',
            col_name,
            col_type,
            default_val
        );
    ELSE
        EXECUTE format(
            'ALTER TABLE public.waste_submissions ADD COLUMN IF NOT EXISTS %I %s',
            col_name,
            col_type
        );
        EXECUTE format(
            'ALTER TABLE public.waste_submissions_recovery ADD COLUMN IF NOT EXISTS %I %s',
            col_name,
            col_type
        );
    END IF;

    -- 4. Insert column metadata including unit into waste_columns
    EXECUTE format(
        'INSERT INTO public.waste_columns (column_name, label, is_deletable, is_in_form, type, unit) VALUES (%L, %L, %L, %L, %L, %L)',
        col_name,
        col_label,
        true,
        false,
        col_type,
        col_unit
    );
END;
$_$;


--
-- Name: check_system_role(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.check_system_role() RETURNS text
    LANGUAGE sql SECURITY DEFINER
    AS $$SELECT COALESCE(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    current_user
  );$$;


--
-- Name: drop_allowed_waste_data_column(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.drop_allowed_waste_data_column(col_name text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
BEGIN
    -- 1. Whitelist validation to prevent unauthorized drops or SQL injection
    IF col_name IN (
        'wet_waste_mix', 
        'dry_waste_landscape', 
        'food_waste_compost_open_air', 
        'food_waste_anaerobic_digestion', 
        'green_waste_compost_open_air', 
        'textile_waste_recycled_reused', 
        'waste_separated_collected', 
        'used_cooking_oil', 
        'aerobic_composting', 
        'anaerobic_composting', 
        'waste_composted', 
        'waste_to_landfill',
        'id',
        'created_at',
        'updated_at',
        'date',
        'data_resource',
        'status',
        'reviewed_by',
        'submitted_by',
        'batch_id',
        'main_disposal_method',
        'collection_point_id',
        'data_resource'
    ) THEN
        RAISE EXCEPTION 'Column % is not allowed to be dropped', col_name;
    END IF;

    -- 2. Execute safe dynamic SQL using quote_ident
    EXECUTE format('ALTER TABLE public.waste_submissions DROP COLUMN %I', col_name);
    EXECUTE format('ALTER TABLE public.waste_submissions_recovery DROP COLUMN %I', col_name);
    EXECUTE format(
        'DELETE FROM public.waste_columns WHERE column_name = %L',
        col_name
    );
END;
$$;


--
-- Name: get_my_role(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_my_role() RETURNS text
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT role FROM public.user_roles WHERE id = auth.uid();
$$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: waste_columns; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.waste_columns (
    id bigint NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    column_name text NOT NULL,
    label text NOT NULL,
    is_deletable boolean DEFAULT true NOT NULL,
    is_in_form boolean DEFAULT false NOT NULL,
    type public."Waste Field Types" NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    deactivated_at timestamp with time zone,
    is_editable boolean DEFAULT true NOT NULL,
    is_public boolean DEFAULT true NOT NULL,
    unit text,
    CONSTRAINT waste_columns_unit_check CHECK ((length(unit) <= 10))
);

ALTER TABLE ONLY public.waste_columns REPLICA IDENTITY FULL;


--
-- Name: TABLE waste_columns; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.waste_columns IS 'stores the states of each columns in the waste submissions table';


--
-- Name: COLUMN waste_columns.deactivated_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.waste_columns.deactivated_at IS 'marks the timpstamp when the user deleted the column';


--
-- Name: toggle_field_is_in_form(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.toggle_field_is_in_form(col_name text) RETURNS SETOF public.waste_columns
    LANGUAGE plpgsql SECURITY DEFINER
    AS $_$BEGIN
    EXECUTE format(
        'UPDATE public.waste_columns SET is_in_form = NOT is_in_form WHERE column_name = $1'
    ) USING col_name;

    -- 2. Dynamic SELECT returning the whole table
    RETURN QUERY SELECT * FROM public.waste_columns ORDER BY id ASC;

END;$_$;


--
-- Name: ai_conversations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ai_conversations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    owner_id uuid NOT NULL,
    title text NOT NULL,
    turn_count integer NOT NULL,
    context jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ai_conversations_context_check CHECK (((context IS NULL) OR (jsonb_typeof(context) = 'object'::text))),
    CONSTRAINT ai_conversations_title_check CHECK (((char_length(title) >= 1) AND (char_length(title) <= 100))),
    CONSTRAINT ai_conversations_turn_count_check CHECK ((turn_count > 0))
);


--
-- Name: ai_messages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ai_messages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    conversation_id uuid NOT NULL,
    turn integer NOT NULL,
    role text NOT NULL,
    question text,
    reply jsonb,
    rerun_of uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ai_messages_check CHECK ((((role = 'user'::text) AND (question IS NOT NULL) AND ((char_length(question) >= 1) AND (char_length(question) <= 2000)) AND (reply IS NULL) AND (rerun_of IS NULL)) OR ((role = 'assistant'::text) AND (question IS NULL) AND (reply IS NOT NULL) AND (jsonb_typeof(reply) = 'object'::text) AND ((reply ->> 'status'::text) IS NOT NULL) AND ((reply ->> 'status'::text) = ANY (ARRAY['SUCCESS'::text, 'NO_DATA'::text, 'CLARIFICATION_REQUIRED'::text, 'UNSUPPORTED'::text]))))),
    CONSTRAINT ai_messages_role_check CHECK ((role = ANY (ARRAY['user'::text, 'assistant'::text]))),
    CONSTRAINT ai_messages_turn_check CHECK ((turn > 0))
);


--
-- Name: audit_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.audit_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    performed_by text NOT NULL,
    action_type public."Audit Log Action Type" NOT NULL,
    record_id text,
    old_data jsonb,
    new_data jsonb,
    status public."Audit Log Status" DEFAULT 'INFO LOG'::public."Audit Log Status" NOT NULL
);


--
-- Name: collection_point; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.collection_point (
    id bigint NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    capacity_litres numeric,
    fill_level numeric DEFAULT '0'::numeric,
    ready_for_collection boolean DEFAULT false NOT NULL,
    not_ready_reason text,
    name text NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    label text NOT NULL,
    CONSTRAINT "collection_point_fillLevel_check" CHECK (((fill_level >= (0)::numeric) AND (fill_level <= (100)::numeric))),
    CONSTRAINT collection_point_label_check CHECK ((length(label) <= 20))
);


--
-- Name: collection_point_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.collection_point ALTER COLUMN id ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.collection_point_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: config; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.config (
    id bigint NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    config_key text NOT NULL,
    config_value text NOT NULL
);

ALTER TABLE ONLY public.config REPLICA IDENTITY FULL;


--
-- Name: config_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.config ALTER COLUMN id ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.config_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: submission_anomalies; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.submission_anomalies (
    id bigint NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    column_name text DEFAULT ''::text NOT NULL,
    status public."Submission Anomaly Status" NOT NULL,
    submission_id uuid NOT NULL,
    reason text DEFAULT ''::text
);


--
-- Name: TABLE submission_anomalies; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.submission_anomalies IS 'Stores all the anomalies detected';


--
-- Name: data_entry_anomalies_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.submission_anomalies ALTER COLUMN id ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.data_entry_anomalies_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: kpi_target; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.kpi_target (
    id bigint NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    title text DEFAULT ''::text NOT NULL,
    "targetValue" bigint DEFAULT '0'::bigint NOT NULL,
    unit text,
    "startDate" date NOT NULL,
    "endDate" date NOT NULL,
    category text,
    metric_key text,
    aggregation public."Kpi Aggregation" NOT NULL,
    collection_point_id bigint,
    disposal_method public."Main Disposal Method",
    archived boolean DEFAULT false NOT NULL
);


--
-- Name: kpi_target_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.kpi_target ALTER COLUMN id ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.kpi_target_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: report_default; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.report_default (
    singleton boolean DEFAULT true NOT NULL,
    template_id uuid NOT NULL,
    CONSTRAINT report_default_singleton_check CHECK (singleton)
);


--
-- Name: report_generations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.report_generations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    actor_id uuid NOT NULL,
    template_id uuid NOT NULL,
    year integer NOT NULL,
    status text DEFAULT 'running'::text NOT NULL,
    started_at timestamp with time zone DEFAULT now() NOT NULL,
    finished_at timestamp with time zone,
    error_code text,
    metadata jsonb,
    CONSTRAINT report_generations_check CHECK (((status = 'running'::text) = (finished_at IS NULL))),
    CONSTRAINT report_generations_check1 CHECK (((status = 'succeeded'::text) = (metadata IS NOT NULL))),
    CONSTRAINT report_generations_check2 CHECK (((status = 'failed'::text) = (error_code IS NOT NULL))),
    CONSTRAINT report_generations_status_check CHECK ((status = ANY (ARRAY['running'::text, 'failed'::text, 'succeeded'::text]))),
    CONSTRAINT report_generations_year_check CHECK (((year >= 2000) AND (year <= 9999)))
);


--
-- Name: report_pending_uploads; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.report_pending_uploads (
    id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: report_templates; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.report_templates (
    id uuid NOT NULL,
    name text NOT NULL,
    storage_key text NOT NULL,
    sha256 text NOT NULL,
    manifest jsonb NOT NULL,
    contract integer NOT NULL,
    generator text NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    original_filename text,
    CONSTRAINT report_templates_check CHECK ((storage_key = (('annual/'::text || (id)::text) || '.docx'::text))),
    CONSTRAINT report_templates_name_check CHECK ((name = 'Annual Report'::text)),
    CONSTRAINT report_templates_sha256_check CHECK ((sha256 ~ '^[0-9a-f]{64}$'::text))
);


--
-- Name: user_collection_point; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_collection_point (
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    user_id uuid NOT NULL,
    collection_point_id bigint NOT NULL
);


--
-- Name: user_roles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_roles (
    id uuid NOT NULL,
    email text NOT NULL,
    role text NOT NULL,
    created_at timestamp with time zone DEFAULT timezone('utc'::text, now()),
    CONSTRAINT user_roles_role_check CHECK ((role = ANY (ARRAY['super_admin'::text, 'admin'::text, 'ptj'::text, 'truck_driver'::text])))
);


--
-- Name: waste_columns_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.waste_columns ALTER COLUMN id ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.waste_columns_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: waste_submissions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.waste_submissions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    date date NOT NULL,
    wet_waste_mix numeric(10,2) DEFAULT 0.00 NOT NULL,
    dry_waste_landscape numeric(10,2) DEFAULT 0.00 NOT NULL,
    food_waste_compost_open_air numeric(10,2) DEFAULT 0.00 NOT NULL,
    food_waste_anaerobic_digestion numeric(10,2) DEFAULT 0.00 NOT NULL,
    green_waste_compost_open_air numeric(10,2) DEFAULT 0.00 NOT NULL,
    textile_waste_recycled_reused numeric(10,2) DEFAULT 0.00 NOT NULL,
    waste_separated_collected numeric(10,2) DEFAULT 0.00 NOT NULL,
    used_cooking_oil numeric(10,2) DEFAULT 0.00 NOT NULL,
    aerobic_composting numeric(10,2) DEFAULT 0.00 NOT NULL,
    anaerobic_composting numeric(10,2) DEFAULT 0.00 NOT NULL,
    waste_composted numeric(10,2) DEFAULT 0.00 NOT NULL,
    waste_to_landfill numeric(10,2) DEFAULT 0.00 NOT NULL,
    main_disposal_method public."Main Disposal Method",
    main_collection_area text,
    data_resource public."Data Resources Value" NOT NULL,
    status public."Waste Submission Status" NOT NULL,
    reviewed_by text,
    submitted_by text NOT NULL,
    batch_id text DEFAULT ''::text,
    collection_point_id bigint,
    CONSTRAINT check_aerobic_composting_non_negative CHECK ((aerobic_composting >= (0)::numeric)),
    CONSTRAINT check_anaerobic_composting_non_negative CHECK ((anaerobic_composting >= (0)::numeric)),
    CONSTRAINT check_dry_waste_landscape_non_negative CHECK ((dry_waste_landscape >= (0)::numeric)),
    CONSTRAINT check_food_waste_anaerobic_digestion_non_negative CHECK ((food_waste_anaerobic_digestion >= (0)::numeric)),
    CONSTRAINT check_food_waste_compost_open_air_non_negative CHECK ((food_waste_compost_open_air >= (0)::numeric)),
    CONSTRAINT check_green_waste_compost_open_air_non_negative CHECK ((green_waste_compost_open_air >= (0)::numeric)),
    CONSTRAINT check_textile_waste_recycled_reused_non_negative CHECK ((textile_waste_recycled_reused >= (0)::numeric)),
    CONSTRAINT check_used_cooking_oil_non_negative CHECK ((used_cooking_oil >= (0)::numeric)),
    CONSTRAINT check_waste_composted_non_negative CHECK ((waste_composted >= (0)::numeric)),
    CONSTRAINT check_waste_separated_collected_non_negative CHECK ((waste_separated_collected >= (0)::numeric)),
    CONSTRAINT check_waste_to_landfill_non_negative CHECK ((waste_to_landfill >= (0)::numeric)),
    CONSTRAINT check_wet_waste_mix_non_negative CHECK ((wet_waste_mix >= (0)::numeric)),
    CONSTRAINT chk_status CHECK (((status)::text = ANY (ARRAY['Pending'::text, 'Approved'::text, 'Rejected'::text])))
);


--
-- Name: waste_submissions_recovery; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.waste_submissions_recovery (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    date date NOT NULL,
    wet_waste_mix numeric(10,2) DEFAULT 0.00 NOT NULL,
    dry_waste_landscape numeric(10,2) DEFAULT 0.00 NOT NULL,
    food_waste_compost_open_air numeric(10,2) DEFAULT 0.00 NOT NULL,
    food_waste_anaerobic_digestion numeric(10,2) DEFAULT 0.00 NOT NULL,
    green_waste_compost_open_air numeric(10,2) DEFAULT 0.00 NOT NULL,
    textile_waste_recycled_reused numeric(10,2) DEFAULT 0.00 NOT NULL,
    waste_separated_collected numeric(10,2) DEFAULT 0.00 NOT NULL,
    used_cooking_oil numeric(10,2) DEFAULT 0.00 NOT NULL,
    aerobic_composting numeric(10,2) DEFAULT 0.00 NOT NULL,
    anaerobic_composting numeric(10,2) DEFAULT 0.00 NOT NULL,
    waste_composted numeric(10,2) DEFAULT 0.00 NOT NULL,
    waste_to_landfill numeric(10,2) DEFAULT 0.00 NOT NULL,
    main_disposal_method public."Main Disposal Method",
    main_collection_area text,
    status text DEFAULT 'Pending'::text NOT NULL,
    reviewed_by text,
    submitted_by text NOT NULL,
    batch_id text,
    deleted_at timestamp with time zone DEFAULT now() NOT NULL,
    data_resource public."Data Resources Value" NOT NULL,
    delete_log_id uuid,
    collection_point_id bigint,
    CONSTRAINT check_aerobic_composting_non_negative CHECK ((aerobic_composting >= (0)::numeric)),
    CONSTRAINT check_anaerobic_composting_non_negative CHECK ((anaerobic_composting >= (0)::numeric)),
    CONSTRAINT check_dry_waste_landscape_non_negative CHECK ((dry_waste_landscape >= (0)::numeric)),
    CONSTRAINT check_food_waste_anaerobic_digestion_non_negative CHECK ((food_waste_anaerobic_digestion >= (0)::numeric)),
    CONSTRAINT check_food_waste_compost_open_air_non_negative CHECK ((food_waste_compost_open_air >= (0)::numeric)),
    CONSTRAINT check_green_waste_compost_open_air_non_negative CHECK ((green_waste_compost_open_air >= (0)::numeric)),
    CONSTRAINT check_textile_waste_recycled_reused_non_negative CHECK ((textile_waste_recycled_reused >= (0)::numeric)),
    CONSTRAINT check_used_cooking_oil_non_negative CHECK ((used_cooking_oil >= (0)::numeric)),
    CONSTRAINT check_waste_composted_non_negative CHECK ((waste_composted >= (0)::numeric)),
    CONSTRAINT check_waste_separated_collected_non_negative CHECK ((waste_separated_collected >= (0)::numeric)),
    CONSTRAINT check_waste_to_landfill_non_negative CHECK ((waste_to_landfill >= (0)::numeric)),
    CONSTRAINT check_wet_waste_mix_non_negative CHECK ((wet_waste_mix >= (0)::numeric)),
    CONSTRAINT chk_status CHECK ((status = ANY (ARRAY['Pending'::text, 'Approved'::text, 'Rejected'::text])))
);


--
-- Name: TABLE waste_submissions_recovery; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.waste_submissions_recovery IS 'This is a duplicate of waste_submissions';


--
-- Name: ai_conversations ai_conversations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_conversations
    ADD CONSTRAINT ai_conversations_pkey PRIMARY KEY (id);


--
-- Name: ai_messages ai_messages_conversation_id_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_messages
    ADD CONSTRAINT ai_messages_conversation_id_id_key UNIQUE (conversation_id, id);


--
-- Name: ai_messages ai_messages_conversation_id_turn_role_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_messages
    ADD CONSTRAINT ai_messages_conversation_id_turn_role_key UNIQUE (conversation_id, turn, role);


--
-- Name: ai_messages ai_messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_messages
    ADD CONSTRAINT ai_messages_pkey PRIMARY KEY (id);


--
-- Name: audit_logs audit_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT audit_logs_pkey PRIMARY KEY (id);


--
-- Name: collection_point collection_point_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.collection_point
    ADD CONSTRAINT collection_point_pkey PRIMARY KEY (id);


--
-- Name: config config_config_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.config
    ADD CONSTRAINT config_config_key_key UNIQUE (config_key);


--
-- Name: config config_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.config
    ADD CONSTRAINT config_pkey PRIMARY KEY (id);


--
-- Name: submission_anomalies data_entry_anomalies_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.submission_anomalies
    ADD CONSTRAINT data_entry_anomalies_pkey PRIMARY KEY (id);


--
-- Name: kpi_target kpi_target_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.kpi_target
    ADD CONSTRAINT kpi_target_pkey PRIMARY KEY (id);


--
-- Name: kpi_target kpi_target_title_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.kpi_target
    ADD CONSTRAINT kpi_target_title_key UNIQUE (title);


--
-- Name: report_default report_default_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_default
    ADD CONSTRAINT report_default_pkey PRIMARY KEY (singleton);


--
-- Name: report_generations report_generations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_generations
    ADD CONSTRAINT report_generations_pkey PRIMARY KEY (id);


--
-- Name: report_pending_uploads report_pending_uploads_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_pending_uploads
    ADD CONSTRAINT report_pending_uploads_pkey PRIMARY KEY (id);


--
-- Name: report_templates report_templates_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_templates
    ADD CONSTRAINT report_templates_pkey PRIMARY KEY (id);


--
-- Name: report_templates report_templates_storage_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_templates
    ADD CONSTRAINT report_templates_storage_key_key UNIQUE (storage_key);


--
-- Name: user_collection_point user_collection_point_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_collection_point
    ADD CONSTRAINT user_collection_point_pkey PRIMARY KEY (user_id, collection_point_id);


--
-- Name: user_roles user_roles_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_email_key UNIQUE (email);


--
-- Name: user_roles user_roles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_pkey PRIMARY KEY (id);


--
-- Name: waste_columns waste_columns_column_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.waste_columns
    ADD CONSTRAINT waste_columns_column_name_key UNIQUE (column_name);


--
-- Name: waste_columns waste_columns_label_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.waste_columns
    ADD CONSTRAINT waste_columns_label_key UNIQUE (label);


--
-- Name: waste_columns waste_columns_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.waste_columns
    ADD CONSTRAINT waste_columns_pkey PRIMARY KEY (id);


--
-- Name: waste_submissions waste_submissions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.waste_submissions
    ADD CONSTRAINT waste_submissions_pkey PRIMARY KEY (id);


--
-- Name: waste_submissions_recovery waste_submissions_recovery_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.waste_submissions_recovery
    ADD CONSTRAINT waste_submissions_recovery_pkey PRIMARY KEY (id);


--
-- Name: ai_conversations_recent; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ai_conversations_recent ON public.ai_conversations USING btree (owner_id, updated_at DESC, id DESC);


--
-- Name: idx_waste_submissions_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_waste_submissions_date ON public.waste_submissions USING btree (date);


--
-- Name: report_generation_running; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX report_generation_running ON public.report_generations USING btree (started_at) WHERE (status = 'running'::text);


--
-- Name: report_generation_template; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX report_generation_template ON public.report_generations USING btree (template_id, started_at);


--
-- Name: user_collection_point_user_id_collection_point_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX user_collection_point_user_id_collection_point_id_idx ON public.user_collection_point USING btree (user_id, collection_point_id);


--
-- Name: waste_submissions_recovery_date_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX waste_submissions_recovery_date_idx ON public.waste_submissions_recovery USING btree (date);


--
-- Name: ai_conversations ai_conversations_owner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_conversations
    ADD CONSTRAINT ai_conversations_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES public.user_roles(id) ON DELETE CASCADE;


--
-- Name: ai_messages ai_messages_conversation_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_messages
    ADD CONSTRAINT ai_messages_conversation_id_fkey FOREIGN KEY (conversation_id) REFERENCES public.ai_conversations(id) ON DELETE CASCADE;


--
-- Name: ai_messages ai_messages_conversation_id_rerun_of_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_messages
    ADD CONSTRAINT ai_messages_conversation_id_rerun_of_fkey FOREIGN KEY (conversation_id, rerun_of) REFERENCES public.ai_messages(conversation_id, id);


--
-- Name: kpi_target kpi_target_collection_point_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.kpi_target
    ADD CONSTRAINT kpi_target_collection_point_id_fkey FOREIGN KEY (collection_point_id) REFERENCES public.collection_point(id) ON UPDATE RESTRICT ON DELETE RESTRICT;


--
-- Name: kpi_target kpi_target_metric_key_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.kpi_target
    ADD CONSTRAINT kpi_target_metric_key_fkey FOREIGN KEY (metric_key) REFERENCES public.waste_columns(column_name);


--
-- Name: report_default report_default_template_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_default
    ADD CONSTRAINT report_default_template_id_fkey FOREIGN KEY (template_id) REFERENCES public.report_templates(id);


--
-- Name: report_generations report_generations_template_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_generations
    ADD CONSTRAINT report_generations_template_id_fkey FOREIGN KEY (template_id) REFERENCES public.report_templates(id);


--
-- Name: user_collection_point user_collection_point_collection_point_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_collection_point
    ADD CONSTRAINT user_collection_point_collection_point_id_fkey FOREIGN KEY (collection_point_id) REFERENCES public.collection_point(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: user_collection_point user_collection_point_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_collection_point
    ADD CONSTRAINT user_collection_point_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: user_roles user_roles_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: waste_submissions waste_submissions_collection_point_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.waste_submissions
    ADD CONSTRAINT waste_submissions_collection_point_id_fkey FOREIGN KEY (collection_point_id) REFERENCES public.collection_point(id) ON UPDATE RESTRICT ON DELETE RESTRICT;


--
-- Name: waste_submissions_recovery waste_submissions_recovery_collection_point_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.waste_submissions_recovery
    ADD CONSTRAINT waste_submissions_recovery_collection_point_id_fkey FOREIGN KEY (collection_point_id) REFERENCES public.collection_point(id) ON UPDATE RESTRICT ON DELETE RESTRICT;


--
-- Name: waste_submissions_recovery waste_submissions_recovery_delete_log_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.waste_submissions_recovery
    ADD CONSTRAINT waste_submissions_recovery_delete_log_id_fkey FOREIGN KEY (delete_log_id) REFERENCES public.audit_logs(id);


--
-- Name: user_roles Admins and Super Admins can view all roles; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admins and Super Admins can view all roles" ON public.user_roles FOR SELECT USING ((public.get_my_role() = ANY (ARRAY['super_admin'::text, 'admin'::text])));


--
-- Name: submission_anomalies Allow public access to submission_anomalies; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow public access to submission_anomalies" ON public.submission_anomalies USING (true) WITH CHECK (true);


--
-- Name: user_roles Super admins have full control over roles; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Super admins have full control over roles" ON public.user_roles USING ((public.get_my_role() = 'super_admin'::text));


--
-- Name: user_roles Users can read own role; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can read own role" ON public.user_roles FOR SELECT USING ((auth.uid() = id));


--
-- Name: ai_conversations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.ai_conversations ENABLE ROW LEVEL SECURITY;

--
-- Name: ai_messages; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.ai_messages ENABLE ROW LEVEL SECURITY;

--
-- Name: collection_point; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.collection_point ENABLE ROW LEVEL SECURITY;

--
-- Name: report_default; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.report_default ENABLE ROW LEVEL SECURITY;

--
-- Name: report_generations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.report_generations ENABLE ROW LEVEL SECURITY;

--
-- Name: report_pending_uploads; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.report_pending_uploads ENABLE ROW LEVEL SECURITY;

--
-- Name: report_templates; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.report_templates ENABLE ROW LEVEL SECURITY;

--
-- Name: submission_anomalies; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.submission_anomalies ENABLE ROW LEVEL SECURITY;

--
-- Name: user_collection_point; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.user_collection_point ENABLE ROW LEVEL SECURITY;

--
-- Name: user_roles; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

--
-- PostgreSQL database dump complete
--

RESET search_path;
RESET row_security;

-- Permissions: the backend uses service_role; the frontend only reads its own role.
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM public, anon, authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;
GRANT SELECT ON public.user_roles TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_role() TO authenticated;

-- Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.config, public.waste_columns, public.collection_point;

-- Storage for report templates
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('report-templates', 'report-templates', false, 10485760,
    ARRAY['application/vnd.openxmlformats-officedocument.wordprocessingml.document']);
CREATE POLICY report_templates_server_only ON storage.objects AS RESTRICTIVE FOR ALL TO anon, authenticated
    USING (bucket_id <> 'report-templates') WITH CHECK (bucket_id <> 'report-templates');

-- Default waste_columns rows
INSERT INTO public.waste_columns
    (id, created_at, column_name, label, is_deletable, is_in_form, type, is_active, is_editable, is_public, unit)
VALUES
    (1, '2026-10-04 02:22:56.800649+00', 'id', 'ID', false, false, 'text', true, false, false, NULL),
    (2, '2026-10-04 02:22:56.800649+00', 'batch_id', 'Batch', false, false, 'text', true, false, false, NULL),
    (4, '2026-10-04 02:22:56.800649+00', 'created_at', 'Created At', false, false, 'text', true, false, false, NULL),
    (5, '2026-10-04 02:22:56.800649+00', 'updated_at', 'Last Updated', false, false, 'text', true, false, false, NULL),
    (17, '2026-08-11 02:20:12.479492+00', 'date', 'Date', false, true, 'date', true, true, true, NULL),
    (18, '2026-08-11 02:20:12.479492+00', 'wet_waste_mix', 'Wet Waste Mix', false, true, 'numeric', true, true, true, 'kg'),
    (19, '2026-08-11 02:20:12.479492+00', 'dry_waste_landscape', 'Dry Waste Landscape', false, true, 'numeric', true, true, true, 'kg'),
    (20, '2026-08-11 02:20:12.479492+00', 'food_waste_compost_open_air', 'Food Waste (Compost)', false, true, 'numeric', true, true, true, 'kg'),
    (21, '2026-08-11 02:20:12.479492+00', 'food_waste_anaerobic_digestion', 'Food Waste (Anaerobic)', false, true, 'numeric', true, true, true, 'kg'),
    (22, '2026-08-11 02:20:12.479492+00', 'green_waste_compost_open_air', 'Green Waste (Compost)', false, true, 'numeric', true, true, true, 'kg'),
    (23, '2026-08-11 02:20:12.479492+00', 'textile_waste_recycled_reused', 'Textile Waste', false, true, 'numeric', true, true, true, 'kg'),
    (24, '2026-08-11 02:20:12.479492+00', 'waste_separated_collected', 'Waste Separated', false, true, 'numeric', true, true, true, 'kg'),
    (25, '2026-08-11 02:20:12.479492+00', 'used_cooking_oil', 'Used Cooking Oil', false, true, 'numeric', true, true, true, 'kg'),
    (26, '2026-08-11 02:20:12.479492+00', 'aerobic_composting', 'Aerobic Compost', false, false, 'numeric', true, false, false, 'kg'),
    (27, '2026-08-11 02:20:12.479492+00', 'anaerobic_composting', 'Anaerobic Compost', false, false, 'numeric', true, false, false, 'kg'),
    (28, '2026-08-11 02:20:12.479492+00', 'waste_composted', 'Waste Composted', false, false, 'numeric', true, false, false, 'kg'),
    (29, '2026-08-11 02:20:12.479492+00', 'waste_to_landfill', 'Waste to Landfill', false, false, 'numeric', true, false, false, 'kg'),
    (30, '2026-08-11 02:20:12.479492+00', 'main_disposal_method', 'Disposal Method', false, true, 'text', true, true, true, NULL),
    (31, '2026-08-11 02:20:12.479492+00', 'main_collection_area', 'Collection Area', false, true, 'text', false, true, true, NULL),
    (32, '2026-12-02 13:17:01.049741+00', 'collection_point_id', 'Main Collection Point', false, true, 'integer', true, true, true, NULL),
    (999991, '2026-10-04 02:22:56.800649+00', 'data_resource', 'Data Resource', false, false, 'text', true, false, false, NULL),
    (999992, '2026-10-04 02:22:56.800649+00', 'reviewed_by', 'Reviewed By', false, false, 'text', true, false, false, NULL),
    (999993, '2026-10-04 02:22:56.800649+00', 'submitted_by', 'Submitted By', false, false, 'text', true, false, false, NULL);

-- Columns added in the app get IDs from 33 onwards
SELECT setval('public.waste_columns_id_seq', 32);

-- Default config rows
INSERT INTO public.config (id, created_at, config_key, config_value)
VALUES
    (5, '2026-06-04 19:45:53.087816+00', 'submissionForm', '{"wet_waste_mix":true,"dry_waste_landscape":true,"food_waste_compost_open_air":false,"food_waste_anaerobic_digestion":true,"green_waste_compost_open_air":true,"textile_waste_recycled_reused":true,"waste_separated_collected":true,"used_cooking_oil":true,"aerobic_composting":true,"anaerobic_composting":true,"waste_composted":true,"waste_to_landfill":true,"main_collection_area":true,"main_disposal_method":true,"testing_column2":false}'),
    (6, '2026-06-06 16:57:22.829295+00', 'public_transparency_config', '{"enabled_tabs":["diversion"],"enabled_subtabs":["graph","table"],"enabled_categories":{"diversion":["foodWasteAnaerobic","foodWasteOpenAir","textileWaste","recyclables","greenWaste"],"recycled":["recyclables","textileWaste","greenWasteOpenAir","foodWasteAnaerobic","foodWasteOpenAir"],"breakdown":["foodWasteOpenAir","foodWasteAnaerobic","greenWasteOpenAir","textileWaste","recyclables"]},"year_range":{"start":"2020","end":"2024"},"is_published":true}'),
    (16, '2026-06-11 18:46:29.435073+00', 'role_permissions', '[{"name":"Super Admin","value":"super_admin","permissions":["Dashboard","Data Submission","Submission Review","Data Management","Audit Logs","Public Transparency","Accounts & Roles","KPI Monitoring","Collection","Collection Point Management","Collection Point Pickup","Update Collection Point","Reports","AI Assistant"]},{"name":"Admin","value":"admin","permissions":["Submission Review","Data Management","Audit Logs","Public Transparency","Data Submission","Reports","Dashboard","Update Collection Point"]},{"name":"PTJ","value":"ptj","permissions":["Update Collection Point"]},{"name":"Truck Driver","value":"truck_driver","permissions":["Collection Point Pickup"]}]'),
    (60, '2026-09-30 05:14:27.927884+00', 'log_level', 'INFO');

-- New config rows get IDs from 61 onwards
SELECT setval('public.config_id_seq', 60);

-- Super admin account. Fill in both values in your SQL Editor before running.
-- Do not commit a real password. If left unchanged, no account is created.
DO $admin$
DECLARE
    admin_email    text := lower('supaeradmin@gmail.com');
    admin_password text := 'admin1234';
    admin_id       uuid := gen_random_uuid();
BEGIN
    IF admin_email = 'your_login_email' OR admin_password = 'YOUR_PASSWORD' THEN
        RAISE NOTICE 'Super admin skipped: email or password not filled in';
        RETURN;
    END IF;

    INSERT INTO auth.users (
        instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
        confirmation_token, recovery_token, email_change_token_new, email_change
    ) VALUES (
        '00000000-0000-0000-0000-000000000000', admin_id, 'authenticated', 'authenticated',
        admin_email, extensions.crypt(admin_password, extensions.gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}', '{}', now(), now(),
        '', '', '', ''
    );

    INSERT INTO auth.identities (
        provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at
    ) VALUES (
        admin_id::text, admin_id,
        jsonb_build_object('sub', admin_id::text, 'email', admin_email, 'email_verified', true),
        'email', now(), now(), now()
    );

    INSERT INTO public.user_roles (id, email, role)
    VALUES (admin_id, admin_email, 'super_admin');
END;
$admin$;

COMMIT;

