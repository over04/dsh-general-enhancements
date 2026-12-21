export const css = `
[data-dsh-general-installed-updates]{display:inline-flex;flex:none}
.dge-updates-modal[role=dialog]{width:min(520px,100%);max-height:100%;gap:14px;padding-bottom:18px}
.dge-updates-modal .dge-updates-body{min-height:0;overflow:auto;overscroll-behavior:contain}
.dge-updates-body>div:first-child{position:sticky;top:0;z-index:1;background:var(--dsw-alias-bg-layer-2);padding:18px 20px 10px}
.dge-updates-body>div:first-child>h2{max-width:calc(100% - 36px);overflow-wrap:anywhere}
.dge-updates-body>div:last-child{padding:0 20px;margin-top:0}
.dge-updates-modal:has(.dge-force) .dge-updates-body>div:first-child>h2{max-width:calc(100% - 164px)}
.dge-updates-modal .dge-force{position:absolute;inset-inline-end:54px;top:18px;z-index:2;max-width:calc(100% - 152px);overflow:hidden;text-overflow:ellipsis}
.dge-updates-modal>div:last-child:not(.dge-updates-body){padding:0 20px}
.dge-updates-actions{width:100%;display:flex;flex-wrap:wrap;align-items:center;gap:8px;justify-content:flex-end}
.dge-updates-actions>label{margin-inline-end:auto}
.dge-updates-actions button,.dge-updates-modal .dge-detail{max-width:100%;white-space:normal;height:auto;min-height:32px}
.dge-updates-list{margin:0;padding:0;list-style:none}
.dge-updates-row{display:flex;gap:6px 12px;flex-wrap:wrap;align-items:center;justify-content:space-between;min-height:54px;border-top:1px solid var(--dsw-alias-border-neutral,#80808030);font-size:14px;min-width:0}
.dge-updates-check{display:flex;gap:10px;align-items:center;min-width:0;cursor:pointer;font-size:14px;min-height:36px}
.dge-updates-check input{flex:none;accent-color:var(--dsw-alias-label-primary);width:16px;height:16px;margin:0;appearance:auto}
.dge-updates-row .dge-updates-check{width:100%;padding:13px 0;align-self:stretch}
.dge-updates-check:has(input:disabled){cursor:default}
.dge-updates-main{flex:1;display:flex;align-items:center;gap:5px 12px;flex-wrap:wrap;min-width:0}
.dge-updates-name{flex:1 1 128px;min-width:0;font-size:14px;font-weight:500;overflow-wrap:anywhere}
.dge-updates-version{display:flex;gap:7px;align-items:center;max-width:100%;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;font-size:13px;overflow-wrap:anywhere;min-width:0}
.dge-updates-version b{font-weight:500;color:var(--dsw-alias-label-primary)}
.dge-updates-version svg{flex:none}
.dge-updates-job{padding:10px 0}
.dge-updates-job .dge-updates-main{flex:1 1 154px;align-items:flex-start;flex-direction:column}
.dge-updates-job .dge-updates-name{flex:auto}
.dge-updates-job small{font-size:12px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.dge-updates-state{padding:10px 0;margin:0;font-size:14px;overflow-wrap:anywhere}
.dge-updates-problem{color:var(--dsw-alias-state-warn-primary,currentColor)}
.dge-updates-progress{position:sticky;top:56px;background:var(--dsw-alias-bg-layer-2);font-size:13px;padding:8px 0;z-index:1}
.dge-updates-progress progress{display:block;width:100%;margin-top:5px;height:5px;accent-color:var(--dsw-alias-label-primary)}
.dge-updates-modal{container-type:inline-size}
@container(max-width:390px){
 .dge-updates-row .dge-updates-main{flex-direction:column;align-items:flex-start;gap:2px}
 .dge-updates-main .dge-updates-name{flex:auto}
 .dge-updates-row .dge-updates-check{padding:10px 0}
 .dge-updates-actions{gap:6px}
 .dge-updates-actions button{padding-inline:10px}
}
@container plugin-page-bar (width < 600px){[data-dsh-general-installed-updates] button{padding-inline:8px}[data-dsh-general-installed-updates] button>span:has(svg){display:none}}
@media(max-width:600px){[data-dsh-general-installed-updates] button>span:has(svg){display:none}[data-dsh-general-installed-updates] button{padding-inline:8px}}
@media(pointer:coarse){.dge-updates-actions .dge-updates-check,.dge-updates-actions button{min-height:44px}}
@media(max-height:440px){.dge-updates-modal[role=dialog]{gap:6px;padding-bottom:8px}.dge-updates-body>div:first-child{padding-block:8px}.dge-updates-modal .dge-force{top:8px}.dge-updates-progress{top:44px}}
`
