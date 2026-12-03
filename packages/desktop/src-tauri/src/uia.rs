use serde_json::{json, Value};

#[cfg(windows)]
mod win_uia {
    use super::*;
    use windows::core::BSTR;
    use windows::Win32::Foundation::HWND;
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED,
    };
    use windows::Win32::UI::Accessibility::{
        CUIAutomation, IUIAutomation, IUIAutomationElement, IUIAutomationInvokePattern,
        IUIAutomationTreeWalker, IUIAutomationValuePattern, UIA_ButtonControlTypeId,
        UIA_CheckBoxControlTypeId, UIA_ComboBoxControlTypeId, UIA_EditControlTypeId,
        UIA_HyperlinkControlTypeId, UIA_InvokePatternId, UIA_ListItemControlTypeId,
        UIA_MenuItemControlTypeId, UIA_RadioButtonControlTypeId, UIA_TabItemControlTypeId,
        UIA_TextControlTypeId, UIA_ValuePatternId, UIA_WindowControlTypeId,
    };
    use windows::Win32::UI::WindowsAndMessaging::GetForegroundWindow;

    fn control_type_name(id: i32) -> &'static str {
        if id == UIA_ButtonControlTypeId.0 { return "Button"; }
        if id == UIA_EditControlTypeId.0 { return "Edit"; }
        if id == UIA_TextControlTypeId.0 { return "Text"; }
        if id == UIA_MenuItemControlTypeId.0 { return "MenuItem"; }
        if id == UIA_HyperlinkControlTypeId.0 { return "Hyperlink"; }
        if id == UIA_CheckBoxControlTypeId.0 { return "CheckBox"; }
        if id == UIA_RadioButtonControlTypeId.0 { return "RadioButton"; }
        if id == UIA_ComboBoxControlTypeId.0 { return "ComboBox"; }
        if id == UIA_ListItemControlTypeId.0 { return "ListItem"; }
        if id == UIA_TabItemControlTypeId.0 { return "TabItem"; }
        if id == UIA_WindowControlTypeId.0 { return "Window"; }
        "Control"
    }

    fn init_uia() -> Result<IUIAutomation, String> {
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER)
                .map_err(|e| format!("CoCreateInstance(CUIAutomation) failed: {e}"))
        }
    }

    fn resolve_root(uia: &IUIAutomation, payload: &Value) -> Result<IUIAutomationElement, String> {
        let hwnd = payload
            .get("hwnd")
            .and_then(|v| v.as_i64())
            .filter(|&v| v != 0)
            .map(|v| HWND(v as isize as *mut core::ffi::c_void))
            .unwrap_or_else(|| unsafe { GetForegroundWindow() });
        if hwnd.0.is_null() {
            return Err("No foreground window available for UI Automation".to_string());
        }
        unsafe {
            uia.ElementFromHandle(hwnd)
                .map_err(|e| format!("ElementFromHandle failed: {e}"))
        }
    }

    fn describe_element(el: &IUIAutomationElement, depth: usize, index: usize) -> Value {
        unsafe {
            let name = el.CurrentName().map(|b| b.to_string()).unwrap_or_default();
            let automation_id = el.CurrentAutomationId().map(|b| b.to_string()).unwrap_or_default();
            let class_name = el.CurrentClassName().map(|b| b.to_string()).unwrap_or_default();
            let control_type_id = el.CurrentControlType().map(|c| c.0).unwrap_or(0);
            let is_enabled = el.CurrentIsEnabled().map(|b| b.as_bool()).unwrap_or(false);
            let is_offscreen = el.CurrentIsOffscreen().map(|b| b.as_bool()).unwrap_or(false);
            let rect = el.CurrentBoundingRectangle().unwrap_or_default();
            let mut patterns: Vec<&'static str> = Vec::new();
            let mut value_text: Option<String> = None;

            if el.GetCurrentPatternAs::<IUIAutomationInvokePattern>(UIA_InvokePatternId).is_ok() {
                patterns.push("invoke");
            }
            if let Ok(vp) = el.GetCurrentPatternAs::<IUIAutomationValuePattern>(UIA_ValuePatternId) {
                patterns.push("value");
                if let Ok(val) = vp.CurrentValue() {
                    let s = val.to_string();
                    if !s.is_empty() && s.len() <= 240 {
                        value_text = Some(s);
                    }
                }
            }

            json!({
                "ref": format!("uia_{depth}_{index}"),
                "depth": depth,
                "name": name,
                "automationId": automation_id,
                "className": class_name,
                "controlType": control_type_name(control_type_id),
                "controlTypeId": control_type_id,
                "enabled": is_enabled,
                "offscreen": is_offscreen,
                "patterns": patterns,
                "value": value_text,
                "bounds": {
                    "x": rect.left,
                    "y": rect.top,
                    "width": (rect.right - rect.left).max(0),
                    "height": (rect.bottom - rect.top).max(0),
                }
            })
        }
    }

    fn walk_tree(
        walker: &IUIAutomationTreeWalker,
        el: &IUIAutomationElement,
        depth: usize,
        max_depth: usize,
        max_nodes: usize,
        out: &mut Vec<Value>,
    ) {
        if out.len() >= max_nodes || depth > max_depth {
            return;
        }
        let info = describe_element(el, depth, out.len());
        let has_identity = !info["name"].as_str().unwrap_or("").is_empty()
            || !info["automationId"].as_str().unwrap_or("").is_empty()
            || !info["patterns"].as_array().map(|a| a.is_empty()).unwrap_or(true);
        if depth == 0 || has_identity {
            out.push(info);
        }
        if depth >= max_depth || out.len() >= max_nodes {
            return;
        }
        let Ok(mut child) = (unsafe { walker.GetFirstChildElement(el) }) else {
            return;
        };
        while out.len() < max_nodes {
            walk_tree(walker, &child, depth + 1, max_depth, max_nodes, out);
            match unsafe { walker.GetNextSiblingElement(&child) } {
                Ok(next) => child = next,
                Err(_) => break,
            }
        }
    }

    fn find_matching_element(
        walker: &IUIAutomationTreeWalker,
        el: &IUIAutomationElement,
        depth: usize,
        max_depth: usize,
        target_name: &str,
        target_automation_id: &str,
        target_control_type: &str,
        visited: &mut usize,
    ) -> Option<IUIAutomationElement> {
        if *visited >= 250 || depth > max_depth {
            return None;
        }
        *visited += 1;
        unsafe {
            let name = el.CurrentName().map(|b| b.to_string()).unwrap_or_default();
            let auto_id = el.CurrentAutomationId().map(|b| b.to_string()).unwrap_or_default();
            let ct = control_type_name(el.CurrentControlType().map(|c| c.0).unwrap_or(0));

            let id_match = !target_automation_id.is_empty() && auto_id.eq_ignore_ascii_case(target_automation_id);
            let name_match = !target_name.is_empty() && name.eq_ignore_ascii_case(target_name);
            let type_ok = target_control_type.is_empty() || ct.eq_ignore_ascii_case(target_control_type);
            if (id_match || name_match) && type_ok {
                return Some(el.clone());
            }
            if depth >= max_depth {
                return None;
            }
            let Ok(mut child) = walker.GetFirstChildElement(el) else {
                return None;
            };
            loop {
                if let Some(found) = find_matching_element(
                    walker,
                    &child,
                    depth + 1,
                    max_depth,
                    target_name,
                    target_automation_id,
                    target_control_type,
                    visited,
                ) {
                    return Some(found);
                }
                match walker.GetNextSiblingElement(&child) {
                    Ok(next) => child = next,
                    Err(_) => break,
                }
            }
        }
        None
    }

    pub fn inspect_tree(payload: &Value) -> Value {
        let uia = match init_uia() {
            Ok(v) => v,
            Err(e) => return json!({ "ok": false, "code": "ENVIRONMENT_UNAVAILABLE", "error": e }),
        };
        let root = match resolve_root(&uia, payload) {
            Ok(v) => v,
            Err(e) => return json!({ "ok": false, "code": "TARGET_WINDOW_MISSING", "error": e }),
        };
        let walker = match unsafe { uia.ControlViewWalker() } {
            Ok(w) => w,
            Err(e) => return json!({ "ok": false, "code": "CAPTURE_FAILED", "error": e.to_string() }),
        };
        let max_depth = payload.get("maxDepth").and_then(|v| v.as_u64()).unwrap_or(4).clamp(1, 8) as usize;
        let max_nodes = payload.get("maxNodes").and_then(|v| v.as_u64()).unwrap_or(80).clamp(5, 250) as usize;
        let mut nodes = Vec::new();
        walk_tree(&walker, &root, 0, max_depth, max_nodes, &mut nodes);
        json!({
            "ok": true,
            "provider": "windows_ui_automation",
            "nodeCount": nodes.len(),
            "nodes": nodes
        })
    }

    pub fn uia_act(payload: &Value) -> Value {
        let uia = match init_uia() {
            Ok(v) => v,
            Err(e) => return json!({ "ok": false, "code": "ENVIRONMENT_UNAVAILABLE", "error": e }),
        };
        let root = match resolve_root(&uia, payload) {
            Ok(v) => v,
            Err(e) => return json!({ "ok": false, "code": "TARGET_WINDOW_MISSING", "error": e }),
        };
        let walker = match unsafe { uia.ControlViewWalker() } {
            Ok(w) => w,
            Err(e) => return json!({ "ok": false, "code": "CAPTURE_FAILED", "error": e.to_string() }),
        };
        let target_name = payload.get("name").and_then(|v| v.as_str()).unwrap_or("");
        let target_auto_id = payload.get("automationId").and_then(|v| v.as_str()).unwrap_or("");
        let target_type = payload.get("controlType").and_then(|v| v.as_str()).unwrap_or("");
        let operation = payload.get("operation").and_then(|v| v.as_str()).unwrap_or("invoke");

        let mut visited = 0usize;
        let Some(el) = find_matching_element(&walker, &root, 0, 6, target_name, target_auto_id, target_type, &mut visited) else {
            return json!({
                "ok": false,
                "code": "TARGET_WINDOW_MISSING",
                "error": format!("No UIA element matched name='{target_name}' automationId='{target_auto_id}'")
            });
        };

        let result = match operation {
            "focus" => unsafe { el.SetFocus().map(|_| json!({ "ok": true, "operation": "focus" })) },
            "set_value" => {
                let text = payload.get("value").and_then(|v| v.as_str()).unwrap_or("");
                unsafe {
                    el.GetCurrentPatternAs::<IUIAutomationValuePattern>(UIA_ValuePatternId)
                        .and_then(|vp| vp.SetValue(&BSTR::from(text)))
                        .map(|_| json!({ "ok": true, "operation": "set_value", "length": text.len() }))
                }
            }
            _ => unsafe {
                el.GetCurrentPatternAs::<IUIAutomationInvokePattern>(UIA_InvokePatternId)
                    .and_then(|ip| ip.Invoke())
                    .map(|_| json!({ "ok": true, "operation": "invoke" }))
            },
        };

        match result {
            Ok(mut out) => {
                out["element"] = describe_element(&el, 0, 0);
                out
            }
            Err(e) => json!({ "ok": false, "code": "CAPABILITY_UNSUPPORTED", "error": format!("UIA {operation} failed: {e}") }),
        }
    }
}

#[cfg(not(windows))]
mod win_uia {
    use super::*;
    pub fn inspect_tree(_: &Value) -> Value { json!({ "ok": false, "code": "ENVIRONMENT_UNAVAILABLE", "error": "Windows only" }) }
    pub fn uia_act(_: &Value) -> Value { json!({ "ok": false, "code": "ENVIRONMENT_UNAVAILABLE", "error": "Windows only" }) }
}

pub fn inspect_tree(payload: &Value) -> Value {
    win_uia::inspect_tree(payload)
}

pub fn uia_act(payload: &Value) -> Value {
    win_uia::uia_act(payload)
}
