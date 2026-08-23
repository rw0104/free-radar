fn main() {
    // 图标文件变更时强制重跑 build script,确保新图标嵌入 exe 资源
    println!("cargo:rerun-if-changed=icons/icon.ico");
    tauri_build::build()
}
