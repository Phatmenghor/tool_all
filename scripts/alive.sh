# alive <pid>: false only when the system says there is no such process. "Operation not permitted" (another user, or a
# sandboxed worker looking outside its sandbox) and any other failure count as alive, so nothing is ever stolen.
alive() {
  local LC_ALL=C err
  err=$(kill -0 "$1" 2>&1) && return 0
  case "$err" in *"No such process"*) return 1 ;; esac
  return 0
}
