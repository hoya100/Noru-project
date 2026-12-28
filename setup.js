document.getElementById("make").onclick = async () => {
  const said = document.getElementById("said");
  const key = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(33)))).replace(/\+/g, "-").replace(/\//g, "_");
  try {
    await navigator.clipboard.writeText(key);
    said.textContent = "복사했어요. 깃허브의 Secret 칸에 붙여 넣으세요. 대화나 문서에는 적지 마세요.";
  } catch { said.textContent = "복사하지 못했어요. 다시 눌러 주세요."; }
};
