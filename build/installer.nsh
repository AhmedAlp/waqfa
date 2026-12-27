; Takes the blocking of adult sites out of Windows when the app is removed, or nobody could switch it off any more. An update leaves it alone.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    StrCpy $R9 0
    ${Do}
      ExecWait '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --shield=has' $R8
      ${If} $R8 != 0
        ${ExitDo}
      ${EndIf}
      ExecShellWait "runas" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "--shield=off" SW_HIDE
      IntOp $R9 $R9 + 1
      ExecWait '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --shield=has' $R8
      ${If} $R8 != 0
      ${OrIf} ${Silent}
      ${OrIf} $R9 > 2
        ${ExitDo}
      ${EndIf}
      MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "Waqfa still blocks adult sites on this PC. Choose Retry and allow the change, or the sites stay blocked after Waqfa is gone." IDRETRY +2
      ${ExitDo}
    ${Loop}
    ; The files are removed right after this, in one try. Windows may hold the program that has just ended for a moment, and it would stay behind.
    StrCpy $R9 0
    ${Do}
      ClearErrors
      FileOpen $R8 "$INSTDIR\${APP_EXECUTABLE_FILENAME}" a
      ${IfNot} ${Errors}
        FileClose $R8
        ${ExitDo}
      ${EndIf}
      Sleep 500
      IntOp $R9 $R9 + 1
    ${LoopUntil} $R9 > 40
  ${endIf}
!macroend
