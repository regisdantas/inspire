CREATE TABLE "chamadas_ia" (
	"id" uuid PRIMARY KEY NOT NULL,
	"sessao_id" uuid NOT NULL,
	"tick" integer NOT NULL,
	"agente" text NOT NULL,
	"versao_prompt" text NOT NULL,
	"modelo" text NOT NULL,
	"entrada" jsonb NOT NULL,
	"saida" jsonb,
	"tokens_entrada" integer DEFAULT 0 NOT NULL,
	"tokens_cache" integer DEFAULT 0 NOT NULL,
	"tokens_saida" integer DEFAULT 0 NOT NULL,
	"custo_usd" double precision DEFAULT 0 NOT NULL,
	"latencia_ms" integer NOT NULL,
	"erro" text,
	"criada_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "conhecimentos" (
	"sessao_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"personagem" text NOT NULL,
	"chave" text,
	"origem" text NOT NULL,
	"texto" text NOT NULL,
	"importancia" integer NOT NULL,
	"versao" integer NOT NULL,
	"criada_no_tick" integer NOT NULL,
	"lembrada_no_tick" integer NOT NULL,
	"encerrada_no_tick" integer,
	"substitui_id" uuid,
	"motivo" text,
	"embedding" vector(1536),
	CONSTRAINT "conhecimentos_sessao_id_id_pk" PRIMARY KEY("sessao_id","id")
);
--> statement-breakpoint
CREATE TABLE "crencas" (
	"sessao_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"personagem" text NOT NULL,
	"chave" text,
	"origem" text NOT NULL,
	"texto" text NOT NULL,
	"importancia" integer NOT NULL,
	"versao" integer NOT NULL,
	"criada_no_tick" integer NOT NULL,
	"lembrada_no_tick" integer NOT NULL,
	"encerrada_no_tick" integer,
	"substitui_id" uuid,
	"motivo" text,
	"embedding" vector(1536),
	CONSTRAINT "crencas_sessao_id_id_pk" PRIMARY KEY("sessao_id","id")
);
--> statement-breakpoint
CREATE TABLE "embeddings" (
	"hash" text PRIMARY KEY NOT NULL,
	"modelo" text NOT NULL,
	"vetor" vector(1536) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "estados" (
	"sessao_id" uuid NOT NULL,
	"personagem" text NOT NULL,
	"tick" integer NOT NULL,
	"emocoes" jsonb NOT NULL,
	"instintos" jsonb NOT NULL,
	"sensacoes" jsonb NOT NULL,
	"personalidade" jsonb NOT NULL,
	"estranhamento" integer NOT NULL,
	"confianca" jsonb NOT NULL,
	"corpo" jsonb NOT NULL,
	CONSTRAINT "estados_sessao_id_personagem_tick_pk" PRIMARY KEY("sessao_id","personagem","tick")
);
--> statement-breakpoint
CREATE TABLE "eventos" (
	"sessao_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"tick" integer NOT NULL,
	"ordem" integer NOT NULL,
	"categoria" text NOT NULL,
	"personagem" text,
	"texto" text NOT NULL,
	"decisao" jsonb,
	CONSTRAINT "eventos_sessao_id_id_pk" PRIMARY KEY("sessao_id","id")
);
--> statement-breakpoint
CREATE TABLE "inspiracoes" (
	"sessao_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"emocao" text NOT NULL,
	"intensidade" integer NOT NULL,
	"tick" integer,
	"enviada_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "inspiracoes_sessao_id_id_pk" PRIMARY KEY("sessao_id","id")
);
--> statement-breakpoint
CREATE TABLE "memorias" (
	"sessao_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"personagem" text NOT NULL,
	"chave" text,
	"origem" text NOT NULL,
	"texto" text NOT NULL,
	"importancia" integer NOT NULL,
	"versao" integer NOT NULL,
	"criada_no_tick" integer NOT NULL,
	"lembrada_no_tick" integer NOT NULL,
	"encerrada_no_tick" integer,
	"substitui_id" uuid,
	"motivo" text,
	"embedding" vector(1536),
	"prazo" text NOT NULL,
	"expira_no_tick" integer,
	"trauma" jsonb,
	CONSTRAINT "memorias_sessao_id_id_pk" PRIMARY KEY("sessao_id","id")
);
--> statement-breakpoint
CREATE TABLE "personagens" (
	"sessao_id" uuid NOT NULL,
	"id" text NOT NULL,
	"nome" text NOT NULL,
	"protagonista" boolean NOT NULL,
	"temperamento" jsonb NOT NULL,
	CONSTRAINT "personagens_sessao_id_id_pk" PRIMARY KEY("sessao_id","id")
);
--> statement-breakpoint
CREATE TABLE "salvamentos" (
	"id" uuid PRIMARY KEY NOT NULL,
	"sessao_id" uuid NOT NULL,
	"tick" integer NOT NULL,
	"nome" text NOT NULL,
	"cena" text NOT NULL,
	"relogio" integer NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessoes" (
	"id" uuid PRIMARY KEY NOT NULL,
	"mapa" text NOT NULL,
	"mapa_versao" text NOT NULL,
	"mapa_hash" text NOT NULL,
	"temperamento_nome" text NOT NULL,
	"temperamento" jsonb NOT NULL,
	"semente" text NOT NULL,
	"situacao" text DEFAULT 'ativa' NOT NULL,
	"cena" text NOT NULL,
	"relogio" integer NOT NULL,
	"tick" integer DEFAULT 0 NOT NULL,
	"exibida_ate" integer DEFAULT 0 NOT NULL,
	"gasto_usd" double precision DEFAULT 0 NOT NULL,
	"gasto_autorizado_usd" double precision NOT NULL,
	"origem" uuid,
	"erro" text,
	"criada_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizada_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessoes_situacao" CHECK ("sessoes"."situacao" in ('ativa', 'pausada', 'erro', 'encerrada'))
);
--> statement-breakpoint
CREATE TABLE "ticks" (
	"sessao_id" uuid NOT NULL,
	"numero" integer NOT NULL,
	"mundo" jsonb NOT NULL,
	"batida" jsonb,
	"semente" text NOT NULL,
	"calculo_ms" integer NOT NULL,
	"exibicao_ms" integer,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ticks_sessao_id_numero_pk" PRIMARY KEY("sessao_id","numero")
);
--> statement-breakpoint
ALTER TABLE "chamadas_ia" ADD CONSTRAINT "chamadas_ia_sessao_id_sessoes_id_fk" FOREIGN KEY ("sessao_id") REFERENCES "public"."sessoes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conhecimentos" ADD CONSTRAINT "conhecimentos_sessao_id_personagem_personagens_sessao_id_id_fk" FOREIGN KEY ("sessao_id","personagem") REFERENCES "public"."personagens"("sessao_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crencas" ADD CONSTRAINT "crencas_sessao_id_personagem_personagens_sessao_id_id_fk" FOREIGN KEY ("sessao_id","personagem") REFERENCES "public"."personagens"("sessao_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "estados" ADD CONSTRAINT "estados_sessao_id_personagem_personagens_sessao_id_id_fk" FOREIGN KEY ("sessao_id","personagem") REFERENCES "public"."personagens"("sessao_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "eventos" ADD CONSTRAINT "eventos_sessao_id_sessoes_id_fk" FOREIGN KEY ("sessao_id") REFERENCES "public"."sessoes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inspiracoes" ADD CONSTRAINT "inspiracoes_sessao_id_sessoes_id_fk" FOREIGN KEY ("sessao_id") REFERENCES "public"."sessoes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "memorias" ADD CONSTRAINT "memorias_sessao_id_personagem_personagens_sessao_id_id_fk" FOREIGN KEY ("sessao_id","personagem") REFERENCES "public"."personagens"("sessao_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "personagens" ADD CONSTRAINT "personagens_sessao_id_sessoes_id_fk" FOREIGN KEY ("sessao_id") REFERENCES "public"."sessoes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "salvamentos" ADD CONSTRAINT "salvamentos_sessao_id_sessoes_id_fk" FOREIGN KEY ("sessao_id") REFERENCES "public"."sessoes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticks" ADD CONSTRAINT "ticks_sessao_id_sessoes_id_fk" FOREIGN KEY ("sessao_id") REFERENCES "public"."sessoes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "chamadas_da_sessao" ON "chamadas_ia" USING btree ("sessao_id","tick");--> statement-breakpoint
CREATE INDEX "conhecimentos_vigentes" ON "conhecimentos" USING btree ("sessao_id","personagem");--> statement-breakpoint
CREATE INDEX "crencas_vigentes" ON "crencas" USING btree ("sessao_id","personagem");--> statement-breakpoint
CREATE INDEX "eventos_em_ordem" ON "eventos" USING btree ("sessao_id","tick","ordem");--> statement-breakpoint
CREATE INDEX "memorias_vigentes" ON "memorias" USING btree ("sessao_id","personagem");--> statement-breakpoint
CREATE INDEX "salvamentos_da_sessao" ON "salvamentos" USING btree ("sessao_id");--> statement-breakpoint
CREATE INDEX "sessoes_recentes" ON "sessoes" USING btree ("atualizada_em");