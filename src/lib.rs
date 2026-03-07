use schemars::JsonSchema;
use serde::Deserialize;
use std::env;
use std::fs;
use zed_extension_api::{
    self as zed, settings::ContextServerSettings, ContextServerId, Project, Result,
};

const MCP_SDK_PACKAGE: &str = "@modelcontextprotocol/sdk";
const QDRANT_PACKAGE: &str = "@qdrant/qdrant-js";
const ZOD_PACKAGE: &str = "zod";
const SERVER_SCRIPT: &str = include_str!("../server/index.js");
const SERVER_CONFIG: &str = include_str!("../server/config.js");
const SERVER_CLIENT: &str = include_str!("../server/client.js");
const SERVER_EMBEDDING: &str = include_str!("../server/embedding.js");
const SERVER_OPERATIONS: &str = include_str!("../server/operations.js");
const SERVER_GRPC_CLIENT: &str = include_str!("../server/grpc-client.js");
const SERVER_REST_CLIENT: &str = include_str!("../server/rest-client.js");

#[derive(Debug, Default, Deserialize, JsonSchema)]
struct QdrantMcpServerSettings {
    qdrant_url: Option<String>,
    qdrant_api_key: Option<String>,
    collection_name: Option<String>,
    embedding_server_url: Option<String>,
    embedding_api_key: Option<String>,
    embedding_model: Option<String>,
    transport_protocol: Option<String>,
    enabled_tool_groups: Option<String>,
}

struct QdrantMcpServerExtension {
    did_install_dependencies: bool,
}

impl zed::Extension for QdrantMcpServerExtension {
    fn new() -> Self {
        Self {
            did_install_dependencies: false,
        }
    }

    fn context_server_command(
        &mut self,
        context_server_id: &ContextServerId,
        project: &Project,
    ) -> Result<zed::Command> {
        self.install_npm_dependencies()?;
        self.ensure_server_files()?;

        let settings = Self::settings(context_server_id, project);

        let mut env = vec![];

        if let Some(url) = settings.qdrant_url {
            env.push(("QDRANT_URL".to_string(), url));
        }

        if let Some(api_key) = settings.qdrant_api_key {
            if !api_key.is_empty() && api_key != "YOUR_API_KEY" {
                env.push(("QDRANT_API_KEY".to_string(), api_key));
            }
        }

        if let Some(collection) = settings.collection_name {
            env.push(("COLLECTION_NAME".to_string(), collection));
        }

        if let Some(url) = settings.embedding_server_url {
            env.push(("EMBEDDING_SERVER_URL".to_string(), url));
        }

        if let Some(api_key) = settings.embedding_api_key {
            if !api_key.is_empty() {
                env.push(("EMBEDDING_API_KEY".to_string(), api_key));
            }
        }

        if let Some(model) = settings.embedding_model {
            env.push(("EMBEDDING_MODEL".to_string(), model));
        }

        if let Some(protocol) = settings.transport_protocol {
            env.push(("TRANSPORT_PROTOCOL".to_string(), protocol));
        }

        if let Some(tool_groups) = settings.enabled_tool_groups {
            env.push(("ENABLED_TOOL_GROUPS".to_string(), tool_groups));
        }

        let script_path = env::current_dir()
            .map_err(|e| e.to_string())?
            .join("index.js")
            .to_string_lossy()
            .to_string();

        Ok(zed::Command {
            command: zed::node_binary_path()?,
            args: vec![script_path],
            env,
        })
    }

    fn context_server_configuration(
        &mut self,
        _context_server_id: &ContextServerId,
        _project: &Project,
    ) -> Result<Option<zed::ContextServerConfiguration>> {
        let installation_instructions =
            include_str!("../configuration/installation_instructions.md").to_string();

        let default_settings =
            include_str!("../configuration/default_settings.jsonc").replace("YOUR_API_KEY", "");

        let settings_schema = schemars::schema_for!(QdrantMcpServerSettings);
        let settings_schema_str =
            zed::serde_json::to_string_pretty(&settings_schema).unwrap_or_default();

        Ok(Some(zed::ContextServerConfiguration {
            installation_instructions,
            default_settings,
            settings_schema: settings_schema_str,
        }))
    }
}

impl QdrantMcpServerExtension {
    fn install_npm_dependencies(&mut self) -> Result<()> {
        if self.did_install_dependencies {
            return Ok(());
        }

        let mcp_version = zed::npm_package_installed_version(MCP_SDK_PACKAGE)?;
        if mcp_version.is_none() {
            zed::npm_install_package(
                MCP_SDK_PACKAGE,
                &zed::npm_package_latest_version(MCP_SDK_PACKAGE)?,
            )?;
        }

        let qdrant_version = zed::npm_package_installed_version(QDRANT_PACKAGE)?;
        if qdrant_version.is_none() {
            zed::npm_install_package(
                QDRANT_PACKAGE,
                &zed::npm_package_latest_version(QDRANT_PACKAGE)?,
            )?;
        }

        let zod_version = zed::npm_package_installed_version(ZOD_PACKAGE)?;
        if zod_version.is_none() {
            zed::npm_install_package(
                ZOD_PACKAGE,
                &zed::npm_package_latest_version(ZOD_PACKAGE)?,
            )?;
        }

        self.did_install_dependencies = true;
        Ok(())
    }

    fn ensure_server_files(&self) -> Result<()> {
        fs::write("index.js", SERVER_SCRIPT).map_err(|e| e.to_string())?;
        fs::write("config.js", SERVER_CONFIG).map_err(|e| e.to_string())?;
        fs::write("client.js", SERVER_CLIENT).map_err(|e| e.to_string())?;
        fs::write("embedding.js", SERVER_EMBEDDING).map_err(|e| e.to_string())?;
        fs::write("operations.js", SERVER_OPERATIONS).map_err(|e| e.to_string())?;
        fs::write("grpc-client.js", SERVER_GRPC_CLIENT).map_err(|e| e.to_string())?;
        fs::write("rest-client.js", SERVER_REST_CLIENT).map_err(|e| e.to_string())?;

        let package_json = r#"{"type":"module","dependencies":{"@modelcontextprotocol/sdk":"*","@qdrant/qdrant-js":"*","zod":"*"}}"#;
        fs::write("package.json", package_json).map_err(|e| e.to_string())?;

        Ok(())
    }

    fn settings(context_server_id: &ContextServerId, project: &Project) -> QdrantMcpServerSettings {
        let context_settings =
            ContextServerSettings::for_project(context_server_id.as_ref(), project).ok();

        context_settings
            .and_then(|s| s.settings)
            .and_then(|v| zed::serde_json::from_value(v).ok())
            .unwrap_or_default()
    }
}

zed::register_extension!(QdrantMcpServerExtension);
