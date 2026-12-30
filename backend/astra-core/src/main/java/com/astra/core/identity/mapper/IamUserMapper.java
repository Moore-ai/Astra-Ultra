package com.astra.core.identity.mapper;

import com.astra.core.identity.entity.IamUser;
import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Select;

@Mapper
public interface IamUserMapper extends BaseMapper<IamUser> {
  /** 锁定目标账号行，避免状态/角色并发修改。 */
  @Select("SELECT * FROM iam_user WHERE id = #{id} FOR UPDATE")
  IamUser lockById(long id);

  /** 锁定当前所有启用中的管理员，用于最后一个管理员保护。 */
  @Select("SELECT * FROM iam_user WHERE role = 'ADMIN' AND status = 'ACTIVE' ORDER BY id FOR UPDATE")
  List<IamUser> lockActiveAdmins();
}
