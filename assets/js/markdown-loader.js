// 获取当前 script 标签
const currentScript = document.currentScript;

// 读取 script URL 参数
const scriptURL = new URL(currentScript.src);

const markdownUrl = scriptURL.searchParams.get("markdownUrl");

async function loadMarkdown() {

    const container = document.getElementById(
        "markdown-content"
    );

    if (!markdownUrl) {
        container.textContent = "Missing markdownUrl parameter";
        return;
    }

    try {

        // 解析 Markdown 文件地址
        const response = await fetch(markdownUrl);

        if (!response.ok) {
            throw new Error(`HTTP Error: ${response.status}`);
        }

        const markdown = await response.text();

        // Markdown -> HTML
        const html = marked.parse(markdown);

        // HTML 安全过滤
        container.innerHTML = DOMPurify.sanitize(html);

    } catch (error) {

        container.textContent =
            "Failed to load Markdown: " + error.message;

        console.error(error);
    }
}

loadMarkdown();